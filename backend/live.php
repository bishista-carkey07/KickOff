<?php
header('Content-Type: application/json');
require_once 'db.php';

$action  = $_GET['action'] ?? '';
$pdo     = DB::getInstance();
$user_id = $_SESSION['user_id'] ?? null;
$role    = $_SESSION['role']    ?? 'guest';

function enforceRole($allowed) {
    global $role;
    if (!in_array($role, $allowed)) {
        echo json_encode(['status'=>'error','message'=>'Unauthorized.']);
        exit;
    }
}

// Schema is now handled entirely by db/final_infinity.sql; no dynamic runtime patching.

switch ($action) {

    /* ── GO LIVE ── */
    case 'go_live':
        enforceRole(['admin']);
        $data = json_decode(file_get_contents('php://input'), true);
        $mid  = (int)($data['match_id'] ?? 0);
        if (!$mid) { echo json_encode(['status'=>'error','message'=>'Missing match_id']); exit; }
        try {
            $nowMs = (int)(microtime(true) * 1000);
            $pdo->prepare("UPDATE matches SET is_live=1, started_at=?, status='active', halftime_done=0, second_half_at=NULL WHERE id=?")
                ->execute([$nowMs, $mid]);
            echo json_encode(['status'=>'success','started_at'=>$nowMs]);
        } catch(Exception $e) { echo json_encode(['status'=>'error','message'=>$e->getMessage()]); }
        break;

    /* ── UNLIVE MATCH (revert live → pending, no tie-sheet changes) ── */
    case 'unlive_match':
        enforceRole(['admin']);
        $data = json_decode(file_get_contents('php://input'), true);
        $mid  = (int)($data['match_id'] ?? 0);
        if (!$mid) { echo json_encode(['status'=>'error','message'=>'Missing match_id']); exit; }
        try {
            // Revert is_live and started_at only — DO NOT touch scores, winner, team assignments, or match_goals
            $pdo->prepare("UPDATE matches SET is_live=0, status='pending', started_at=NULL, halftime_done=0, second_half_at=NULL WHERE id=? AND status != 'completed'")
                ->execute([$mid]);
            echo json_encode(['status'=>'success','message'=>'Match un-liven. Tie-sheet unchanged.']);
        } catch(Exception $e) { echo json_encode(['status'=>'error','message'=>$e->getMessage()]); }
        break;

    /* ── END MATCH (admin picks winner) ── */
    case 'set_winner':
        enforceRole(['admin']);
        $data      = json_decode(file_get_contents('php://input'), true);
        $mid       = (int)($data['match_id']  ?? 0);
        $winnerId  = (int)($data['winner_id'] ?? 0);
        if (!$mid || !$winnerId) { echo json_encode(['status'=>'error','message'=>'Missing match_id or winner_id']); exit; }
        try {
            $pdo->beginTransaction();

            // Update this match
            $pdo->prepare("UPDATE matches SET is_live=0, status='completed', winner_id=? WHERE id=?")
                ->execute([$winnerId, $mid]);

            // Advance winner to next round
            $m = $pdo->prepare("SELECT tournament_id, round, match_number FROM matches WHERE id=?");
            $m->execute([$mid]);
            $match = $m->fetch();

            if ($match) {
                $nextRound = $match['round'] + 1;
                $nextMatchNum = (int)ceil($match['match_number'] / 2);
                $slot = ($match['match_number'] % 2 === 1) ? 'team1_id' : 'team2_id';

                $upd = $pdo->prepare("UPDATE matches SET `$slot`=? WHERE tournament_id=? AND round=? AND match_number=?");
                $upd->execute([$winnerId, $match['tournament_id'], $nextRound, $nextMatchNum]);
            }

            $pdo->commit();
            echo json_encode(['status'=>'success']);
        } catch(Exception $e) {
            $pdo->rollBack();
            echo json_encode(['status'=>'error','message'=>$e->getMessage()]);
        }
        break;

    /* ── ADD GOAL (must include scorer) ── */
    case 'add_goal':
        enforceRole(['admin']);
        $data      = json_decode(file_get_contents('php://input'), true);
        $mid       = (int)($data['match_id']  ?? 0);
        $teamId    = (int)($data['team_id']   ?? 0);
        $playerId  = (int)($data['player_id'] ?? 0);
        $minute    = (int)($data['minute']    ?? 0);

        if (!$mid || !$teamId || !$playerId || $minute < 1) {
            echo json_encode(['status'=>'error','message'=>'match_id, team_id, player_id, and minute (≥1) are all required.']);
            exit;
        }
        try {
            $pdo->beginTransaction();

            // Insert goal event
            $pdo->prepare("INSERT INTO match_goals (match_id,team_id,player_id,minute) VALUES (?,?,?,?)")
                ->execute([$mid, $teamId, $playerId, $minute]);

            // Count goals per team in this match, update match scores
            $g = $pdo->prepare("SELECT team_id, COUNT(*) AS cnt FROM match_goals WHERE match_id=? GROUP BY team_id");
            $g->execute([$mid]);
            $goals = $g->fetchAll(PDO::FETCH_KEY_PAIR);

            // Get team1_id / team2_id for this match
            $ms = $pdo->prepare("SELECT team1_id, team2_id FROM matches WHERE id=?");
            $ms->execute([$mid]);
            $matchRow = $ms->fetch();

            $s1 = $goals[$matchRow['team1_id']] ?? 0;
            $s2 = $goals[$matchRow['team2_id']] ?? 0;

            $pdo->prepare("UPDATE matches SET team1_score=?, team2_score=? WHERE id=?")
                ->execute([$s1, $s2, $mid]);

            // Update player goal stats (total_goals + 1)
            $pdo->prepare("UPDATE players SET total_goals = total_goals + 1 WHERE id=?")
                ->execute([$playerId]);

            $pdo->commit();

            // Return updated match state
            $ms2 = $pdo->prepare("SELECT team1_score,team2_score FROM matches WHERE id=?");
            $ms2->execute([$mid]);
            $scores = $ms2->fetch();
            echo json_encode(['status'=>'success','score'=>$scores]);
        } catch(Exception $e) {
            $pdo->rollBack();
            echo json_encode(['status'=>'error','message'=>$e->getMessage()]);
        }
        break;

    /* ── GET LIVE MATCHES (poll) ── */
    case 'get_live':
        try {
            $stmt = $pdo->prepare("
                SELECT m.id, m.tournament_id, m.round, m.match_number,
                       m.team1_id, m.team2_id, m.team1_score, m.team2_score,
                       m.winner_id, m.status, m.is_live,
                       m.started_at, m.halftime_done, m.second_half_at,
                       t1.name AS team1_name, t2.name AS team2_name,
                       tn.name AS tourn_name
                FROM matches m
                LEFT JOIN teams t1 ON m.team1_id = t1.id
                LEFT JOIN teams t2 ON m.team2_id = t2.id
                LEFT JOIN tournaments tn ON m.tournament_id = tn.id
                WHERE m.is_live = 1
                ORDER BY m.started_at ASC
            ");
            $stmt->execute();
            $matches = $stmt->fetchAll();

            // Attach goals
            foreach ($matches as &$match) {
                $gs = $pdo->prepare("
                    SELECT mg.minute, mg.team_id, p.display_name AS scorer, p.id AS player_id
                    FROM match_goals mg
                    JOIN players p ON mg.player_id = p.id
                    WHERE mg.match_id = ?
                    ORDER BY mg.minute ASC, mg.id ASC
                ");
                $gs->execute([$match['id']]);
                $match['goals'] = $gs->fetchAll();
            }

            echo json_encode(['status'=>'success','matches'=>$matches]);
        } catch(Exception $e) {
            echo json_encode(['status'=>'error','message'=>$e->getMessage()]);
        }
        break;

    /* ── GET SINGLE MATCH DETAIL (for scoring panel) ── */
    case 'get_match':
        $mid = (int)($_GET['match_id'] ?? 0);
        if (!$mid) { echo json_encode(['status'=>'error','message'=>'Missing match_id']); exit; }
        try {
            $ms = $pdo->prepare("
                SELECT m.*, t1.name AS team1_name, t2.name AS team2_name,
                       tn.name AS tourn_name
                FROM matches m
                LEFT JOIN teams t1 ON m.team1_id = t1.id
                LEFT JOIN teams t2 ON m.team2_id = t2.id
                LEFT JOIN tournaments tn ON m.tournament_id = tn.id
                WHERE m.id = ?
            ");
            $ms->execute([$mid]);
            $match = $ms->fetch();
            if (!$match) { echo json_encode(['status'=>'error','message'=>'Match not found']); exit; }

            // Goals
            $gs = $pdo->prepare("
                SELECT mg.minute, mg.team_id, p.display_name AS scorer, p.id AS player_id
                FROM match_goals mg JOIN players p ON mg.player_id = p.id
                WHERE mg.match_id = ? ORDER BY mg.minute ASC, mg.id ASC
            ");
            $gs->execute([$mid]);
            $match['goals'] = $gs->fetchAll();

            // Players in both teams
            $ps = $pdo->prepare("
                SELECT tr.team_id, p.id, p.display_name, p.position
                FROM team_roster tr JOIN players p ON tr.player_id = p.id
                WHERE tr.team_id IN (?,?) AND tr.tournament_id = ?
                ORDER BY p.position ASC, p.display_name ASC
            ");
            $ps->execute([$match['team1_id'], $match['team2_id'], $match['tournament_id']]);
            $players = $ps->fetchAll();

            $match['team1_players'] = array_values(array_filter($players, fn($r) => $r['team_id'] == $match['team1_id']));
            $match['team2_players'] = array_values(array_filter($players, fn($r) => $r['team_id'] == $match['team2_id']));

            echo json_encode(['status'=>'success','match'=>$match]);
        } catch(Exception $e) {
            echo json_encode(['status'=>'error','message'=>$e->getMessage()]);
        }
        break;

    /* ── END MATCH (admin finishes live match) ── */
    case 'end_match':
        enforceRole(['admin']);
        $data = json_decode(file_get_contents('php://input'), true);
        $mid  = (int)($data['match_id']  ?? 0);
        $winnerId = (int)($data['winner_id'] ?? 0);
        if (!$mid || !$winnerId) { echo json_encode(['status'=>'error','message'=>'match_id and winner_id required']); exit; }
        try {
            $pdo->beginTransaction();
            $pdo->prepare("UPDATE matches SET is_live=0, status='completed', winner_id=? WHERE id=?")
                ->execute([$winnerId, $mid]);

            // Advance to next round
            $m = $pdo->prepare("SELECT tournament_id, round, match_number FROM matches WHERE id=?");
            $m->execute([$mid]);
            $match = $m->fetch();
            if ($match) {
                $nextRound    = $match['round'] + 1;
                $nextMatchNum = (int)ceil($match['match_number'] / 2);
                $slot         = ($match['match_number'] % 2 === 1) ? 'team1_id' : 'team2_id';
                $pdo->prepare("UPDATE matches SET `$slot`=? WHERE tournament_id=? AND round=? AND match_number=?")
                    ->execute([$winnerId, $match['tournament_id'], $nextRound, $nextMatchNum]);
            }
            $pdo->commit();
            echo json_encode(['status'=>'success']);
        } catch(Exception $e) {
            $pdo->rollBack();
            echo json_encode(['status'=>'error','message'=>$e->getMessage()]);
        }
        break;

    /* ── RESET MATCH (Undo winner/scores) ── */
    case 'reset_match':
        enforceRole(['admin']);
        $data = json_decode(file_get_contents('php://input'), true);
        $mid  = (int)($data['match_id'] ?? 0);
        if (!$mid) { echo json_encode(['status'=>'error','message'=>'Missing match_id']); exit; }

        try {
            $pdo->beginTransaction();

            // 1. Get existing match details
            $m = $pdo->prepare("SELECT * FROM matches WHERE id=?");
            $m->execute([$mid]);
            $match = $m->fetch();
            if (!$match) throw new Exception("Match not found.");

            // 2. Identify and decrement player goal stats for goals in THIS match
            $gs = $pdo->prepare("SELECT player_id FROM match_goals WHERE match_id=?");
            $gs->execute([$mid]);
            $playerIds = $gs->fetchAll(PDO::FETCH_COLUMN);

            if (!empty($playerIds)) {
                $counts = array_count_values($playerIds);
                foreach ($counts as $pid => $c) {
                    $pdo->prepare("UPDATE players SET total_goals = GREATEST(0, total_goals - ?) WHERE id=?")
                        ->execute([$c, $pid]);
                }
            }

            // 3. Delete match goals
            $pdo->prepare("DELETE FROM match_goals WHERE match_id=?")->execute([$mid]);

            // 4. Update next round match (remove the advancing team)
            $nextRound    = $match['round'] + 1;
            $nextMatchNum = (int)ceil($match['match_number'] / 2);
            $slot         = ($match['match_number'] % 2 === 1) ? 'team1_id' : 'team2_id';

            // Only clear next round IF it was actually advanced to (might not exist if it was final)
            $pdo->prepare("UPDATE matches SET `$slot` = NULL WHERE tournament_id=? AND round=? AND match_number=?")
                ->execute([$match['tournament_id'], $nextRound, $nextMatchNum]);

            // 5. Revert this match state
            $pdo->prepare("UPDATE matches SET 
                status='pending', 
                winner_id=NULL, 
                team1_score=0, 
                team2_score=0, 
                is_live=0, 
                started_at=NULL, 
                halftime_done=0, 
                second_half_at=NULL 
                WHERE id=?")
                ->execute([$mid]);

            $pdo->commit();
            echo json_encode(['status'=>'success']);
        } catch(Exception $e) {
            $pdo->rollBack();
            echo json_encode(['status'=>'error','message'=>$e->getMessage()]);
        }
        break;

    default:
        echo json_encode(['status'=>'error','message'=>'Unknown action']);
}
// End of file
