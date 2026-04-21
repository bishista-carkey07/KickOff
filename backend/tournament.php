<?php
header('Content-Type: application/json');
require_once 'db.php';

$action = $_GET['action'] ?? '';
$pdo = DB::getInstance();
$user_id = $_SESSION['user_id'] ?? null;
$role = $_SESSION['role'] ?? 'guest';

// Helper to enforce auth
function enforce($allowed_roles) {
    global $role;
    if (!in_array($role, $allowed_roles)) {
        echo json_encode(["status" => "error", "message" => "Unauthorized access."]);
        exit;
    }
}

// Generate a unique alphanumeric player code like KO1A2B3C4D
function makePlayerCode($pdo) {
    do {
        $code = 'KO' . strtoupper(substr(bin2hex(random_bytes(4)), 0, 8));
        $chk = $pdo->prepare("SELECT id FROM players WHERE player_code = ?");
        $chk->execute([$code]);
    } while ($chk->fetch());
    return $code;
}

function ensureMatchNumberColumn($pdo) {
    static $ready = false;
    if ($ready) return;
    // MySQL 8.0 does not support IF NOT EXISTS on ALTER TABLE ADD COLUMN
    // Use INFORMATION_SCHEMA to check first
    $check = $pdo->prepare("
        SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'matches'
          AND COLUMN_NAME = 'match_number'
    ");
    $check->execute();
    if ((int)$check->fetchColumn() === 0) {
        $pdo->exec("ALTER TABLE matches ADD COLUMN match_number INT DEFAULT 1");
    }
    $ready = true;
}

function autoFormAlphaTeams($pdo, $tid, $team_size = 7) {
    // Force 7 if not specified or invalid
    if (!$team_size || $team_size < 2) $team_size = 7;

    $cnt_st = $pdo->prepare("SELECT COUNT(*) FROM teams WHERE tournament_id = ? AND name LIKE 'Draft_%'");
    $cnt_st->execute([$tid]);
    $start_index = (int)$cnt_st->fetchColumn();

    $teams_created = 0;
    $sub_upd  = $pdo->prepare("UPDATE team_roster SET is_sub = 1, team_id = NULL WHERE id = ?");
    $upd      = $pdo->prepare("UPDATE team_roster SET team_id = ?, is_sub = 0 WHERE id = ?");
    $ins_team = $pdo->prepare("INSERT INTO teams (tournament_id, name) VALUES (?, ?)");

    while (true) {
        // Re-fetch pool each loop to avoid using already-assigned players
        $pool_st = $pdo->prepare("
            SELECT tr.id, tr.player_id, p.position
            FROM team_roster tr
            JOIN players p ON tr.player_id = p.id
            WHERE tr.tournament_id = ? AND tr.team_id IS NULL
            ORDER BY tr.id ASC
        ");
        $pool_st->execute([$tid]);
        $pool = $pool_st->fetchAll();

        // Need at least team_size players to form a team
        if (count($pool) < $team_size) {
            // Mark all remaining as subs
            foreach ($pool as $r) { $sub_upd->execute([$r['id']]); }
            break;
        }

        $gk_pool    = array_values(array_filter($pool, fn($row) => $row['position'] === 'GK'));
        $field_pool = array_values(array_filter($pool, fn($row) => $row['position'] !== 'GK'));

        // Each team MUST have 1 GK and (team_size - 1) field players
        if (count($gk_pool) < 1 || count($field_pool) < ($team_size - 1)) {
            // Mark all remaining as subs
            foreach ($pool as $r) { $sub_upd->execute([$r['id']]); }
            break;
        }

        // Strictly pick only 7 (1 GK + 6 Field)
        $selected = [];
        $selected[] = array_shift($gk_pool);
        for ($i = 0; $i < $team_size - 1; $i++) {
            $selected[] = $field_pool[$i];
        }

        // Create the team
        $ins_team->execute([$tid, 'Draft_' . ($start_index + $teams_created + 1)]);
        $team_id = $pdo->lastInsertId();
        $teams_created++;

        // Assign exactly the selected ones
        foreach ($selected as $row) {
            $upd->execute([$team_id, $row['id']]);
        }
    }

    return $teams_created;
}

function rebuildAlphaTeams($pdo, $tid, $team_size = 7) {
    $pdo->prepare("DELETE FROM matches WHERE tournament_id = ?")->execute([$tid]);
    $pdo->prepare("DELETE FROM teams WHERE tournament_id = ?")->execute([$tid]);
    $pdo->prepare("UPDATE team_roster SET team_id = NULL, is_sub = 0 WHERE tournament_id = ?")->execute([$tid]);
    return autoFormAlphaTeams($pdo, $tid, $team_size);
}

switch ($action) {
    case 'list_tournaments':
        // Optional filters: status, mode
        $status = $_GET['status'] ?? null;
        $mode = $_GET['mode'] ?? null;

        $sql = "SELECT * FROM tournaments WHERE 1=1";
        $params = [];
        if ($status) { $sql .= " AND status = ?"; $params[] = $status; }
        if ($mode) { $sql .= " AND mode = ?"; $params[] = $mode; }
        $sql .= " ORDER BY created_at DESC";

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $tourneys = $stmt->fetchAll();
        
        // Count registrations for each
        foreach ($tourneys as &$t) {
            if ($t['mode'] === 'alpha') {
                // NOTE: Do NOT call rebuildAlphaTeams here — it destroys user-registered team names!

                $st = $pdo->prepare("SELECT COUNT(*) FROM teams WHERE tournament_id = ?");
                $st->execute([$t['id']]);
                $team_count = (int)$st->fetchColumn();

                $assigned_st = $pdo->prepare("SELECT COUNT(*) FROM team_roster WHERE tournament_id = ? AND team_id IS NOT NULL");
                $assigned_st->execute([$t['id']]);
                $assigned_count = (int)$assigned_st->fetchColumn();

                $leftout_st = $pdo->prepare("SELECT COUNT(*) FROM team_roster WHERE tournament_id = ? AND team_id IS NULL");
                $leftout_st->execute([$t['id']]);
                $leftout_count = (int)$leftout_st->fetchColumn();

                $t['team_count'] = $team_count;
                $t['player_count'] = $assigned_count;
                $t['leftout_count'] = $leftout_count;
                $t['registered_count'] = $team_count . " Teams | " . $assigned_count . " Players | " . $leftout_count . " Left Out";

                $bracket_st = $pdo->prepare("SELECT COUNT(*) FROM matches WHERE tournament_id = ?");
                $bracket_st->execute([$t['id']]);
                $t['has_bracket'] = ((int)$bracket_st->fetchColumn()) > 0;
            } else if ($t['mode'] === 'beta') {
                $st = $pdo->prepare("SELECT COUNT(*) FROM team_roster WHERE tournament_id = ? AND team_id IS NULL");
                $st->execute([$t['id']]);
                $t['registered_count'] = $st->fetchColumn() . " Players";
                $t['has_bracket'] = false;
            } else {
                $t['registered_count'] = "N/A";
                $t['has_bracket'] = false;
            }
        }
        echo json_encode(["status" => "success", "data" => $tourneys]);
        break;

    case 'get_roster':
        $tid = $_GET['tournament_id'] ?? null;
        if(!$tid) { echo json_encode(["status"=>"error", "message"=>"Missing tournament ID"]); exit; }
        
        try {
            // get teams
            $teams_st = $pdo->prepare("SELECT id, name FROM teams WHERE tournament_id = ?");
            $teams_st->execute([$tid]);
            $teams = $teams_st->fetchAll();
            
            // get players in each team
            foreach($teams as &$t) {
                $pst = $pdo->prepare("SELECT p.id, p.display_name, p.position, p.total_goals, p.total_assists FROM team_roster tr JOIN players p ON tr.player_id = p.id WHERE tr.team_id = ? AND tr.tournament_id = ?");
                $pst->execute([$t['id'], $tid]);
                $t['players'] = $pst->fetchAll();
            }
            // get substitutes (team_id is null) for this tournament
            $sst = $pdo->prepare("SELECT p.id, p.display_name, p.position FROM team_roster tr JOIN players p ON tr.player_id = p.id WHERE tr.tournament_id = ? AND tr.team_id IS NULL");
            $sst->execute([$tid]);
            $subs = $sst->fetchAll();
            
            echo json_encode(["status"=>"success", "teams"=>$teams, "substitutes"=>$subs]);
        } catch(Exception $e) {
            echo json_encode(["status"=>"error", "message"=>$e->getMessage()]);
        }
        break;

    case 'create_tournament':
        enforce(['admin']);
        $data = json_decode(file_get_contents('php://input'), true);
        $name = $data['name']      ?? 'New Tournament';
        $mode = $data['mode']      ?? 'alpha';
        $size = (int)($data['team_size'] ?? 7);
        if ($size < 2) $size = 7;
        
        if (!in_array($mode, ['alpha', 'beta', 'chaos'])) {
            echo json_encode(["status" => "error", "message" => "Invalid mode."]);
            exit;
        }

        try {
            $stmt = $pdo->prepare("INSERT INTO tournaments (name, mode, team_size, status) VALUES (?, ?, ?, 'signing_up')");
            $stmt->execute([$name, $mode, $size]);
            echo json_encode(["status" => "success", "tournament_id" => $pdo->lastInsertId()]);
        } catch (Exception $e) {
            echo json_encode(["status" => "error", "message" => $e->getMessage()]);
        }
        break;

    case 'update_tournament':
        enforce(['admin']);
        $data = json_decode(file_get_contents('php://input'), true);
        $tid  = (int)($data['tournament_id'] ?? 0);
        $name = $data['name'] ?? null;
        $size = isset($data['team_size']) ? (int)$data['team_size'] : null;

        if (!$tid) {
            echo json_encode(["status" => "error", "message" => "Missing tournament_id."]);
            exit;
        }

        try {
            $fields = [];
            $params = [];
            if ($name !== null) { $fields[] = "name = ?"; $params[] = $name; }
            if ($size !== null && $size >= 2) { $fields[] = "team_size = ?"; $params[] = $size; }

            if (empty($fields)) {
                echo json_encode(["status" => "error", "message" => "Nothing to update."]);
                exit;
            }

            $params[] = $tid;
            $sql = "UPDATE tournaments SET " . implode(", ", $fields) . " WHERE id = ?";
            $pdo->prepare($sql)->execute($params);
            echo json_encode(["status" => "success", "message" => "Tournament updated."]);
        } catch (Exception $e) {
            echo json_encode(["status" => "error", "message" => $e->getMessage()]);
        }
        break;

    case 'register_team':
        enforce(['player', 'admin']); 
        $data = json_decode(file_get_contents('php://input'), true);
        $tid = $data['tournament_id'] ?? null;
        $tname = $data['team_name'] ?? null;
        $players = $data['players'] ?? [];

        if (!$tid || !$tname || count($players) < 1) { 
            echo json_encode(["status" => "error", "message" => "Missing data or no players provided."]); 
            exit; 
        }

        try {
            // Check if tournament is signing_up and get the required team_size
            $st = $pdo->prepare("SELECT status, mode, team_size FROM tournaments WHERE id = ?");
            $st->execute([$tid]);
            $tourn = $st->fetch();
            if (!$tourn || $tourn['status'] !== 'signing_up' || $tourn['mode'] !== 'alpha') {
                throw new Exception("Tournament not available for team registration.");
            }

            $required_size = (int)($tourn['team_size'] ?? 7);
            if (count($players) !== $required_size) {
                echo json_encode(["status" => "error", "message" => "Exactly {$required_size} players required for this tournament."]);
                exit;
            }

            $pdo->beginTransaction();

            $stmt = $pdo->prepare("INSERT INTO teams (tournament_id, name) VALUES (?, ?)");
            $stmt->execute([$tid, $tname]);
            $team_id = $pdo->lastInsertId();

            $ins_player = $pdo->prepare("INSERT INTO players (display_name, position, user_id, player_code) VALUES (?, ?, NULL, ?)");
            $ins_roster = $pdo->prepare("INSERT INTO team_roster (tournament_id, team_id, player_id) VALUES (?, ?, ?)");

            foreach ($players as $p) {
                $p_name = $p['name'] ?? 'Unknown';
                $p_pos  = $p['pos'] ?? 'MF';
                $p_code = makePlayerCode($pdo);
                $ins_player->execute([$p_name, $p_pos, $p_code]);
                $p_id = $pdo->lastInsertId();
                $ins_roster->execute([$tid, $team_id, $p_id]);
            }

            $pdo->commit();
            echo json_encode(["status" => "success"]);
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            echo json_encode(["status" => "error", "message" => $e->getMessage()]);
        }
        break;

    case 'register_solo':
        enforce(['player']);
        $data = json_decode(file_get_contents('php://input'), true);
        $tid = $data['tournament_id'] ?? null;

        if (!$tid || !$user_id) { echo json_encode(["status" => "error", "message" => "Invalid registration."]); exit; }

        try {
            // Get player ID for the user
            $p_st = $pdo->prepare("SELECT id FROM players WHERE user_id = ?");
            $p_st->execute([$user_id]);
            $player = $p_st->fetch();
            if (!$player) throw new Exception("No player profile found.");
            
            $player_id = $player['id'];

            // Check duplicate
            $chk = $pdo->prepare("SELECT id FROM team_roster WHERE tournament_id = ? AND player_id = ?");
            $chk->execute([$tid, $player_id]);
            if ($chk->fetch()) throw new Exception("You are already registered.");

            $stmt = $pdo->prepare("INSERT INTO team_roster (tournament_id, player_id, team_id, is_sub) VALUES (?, ?, NULL, 0)");
            $stmt->execute([$tid, $player_id]);
            echo json_encode(["status" => "success"]);
        } catch (Exception $e) {
            echo json_encode(["status" => "error", "message" => $e->getMessage()]);
        }
        break;

    case 'register_group':
        // One logged-in player registers multiple people for individual tournament pool
        enforce(['player', 'admin']);
        $data = json_decode(file_get_contents('php://input'), true);
        $tid     = $data['tournament_id'] ?? null;
        $players = $data['players'] ?? [];   // [{name, pos}, ...]

        if (!$tid || count($players) !== 1) {
            echo json_encode(["status" => "error", "message" => "Submit exactly one player at a time."]);
            exit;
        }

        try {
            // Verify tournament is open for registration (Alpha/Beta compatibility)
            $st = $pdo->prepare("SELECT status, mode FROM tournaments WHERE id = ?");
            $st->execute([$tid]);
            $tourn = $st->fetch();
            if (!$tourn || $tourn['status'] !== 'signing_up' || !in_array($tourn['mode'], ['alpha', 'beta'])) {
                throw new Exception("Tournament is not open for registration.");
            }

            $pdo->beginTransaction();

            $ins_player = $pdo->prepare("INSERT INTO players (display_name, position, user_id, player_code) VALUES (?, ?, NULL, ?)");
            $p = $players[0];
            $p_name = trim($p['name'] ?? '');
            $p_pos  = $p['pos'] ?? 'MF';
            if (!$p_name) throw new Exception("No valid player was provided.");

            $p_code = makePlayerCode($pdo);
            $ins_player->execute([$p_name, $p_pos, $p_code]);
            $p_id = $pdo->lastInsertId();

            $ins_roster = $pdo->prepare("INSERT INTO team_roster (tournament_id, player_id, team_id, is_sub) VALUES (?, ?, NULL, 0)");
            $ins_roster->execute([$tid, $p_id]);

            $pdo->commit();
            echo json_encode(["status" => "success", "added" => 1]);
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            echo json_encode(["status" => "error", "message" => $e->getMessage()]);
        }
        break;

    case 'generate_bracket':
        enforce(['admin']);
        $data = json_decode(file_get_contents('php://input'), true);
        $tid  = $data['tournament_id'] ?? null;
        if (!$tid) { echo json_encode(["status"=>"error","message"=>"Missing tournament ID"]); exit; }

        try {
            $pdo->beginTransaction();
            ensureMatchNumberColumn($pdo);

            $existing = $pdo->prepare("SELECT COUNT(*) FROM matches WHERE tournament_id = ?");
            $existing->execute([$tid]);
            if ((int)$existing->fetchColumn() > 0) {
                throw new Exception("Bracket already generated. Undo it first.");
            }

            $pdo->prepare("UPDATE tournaments SET status = 'active' WHERE id = ? AND mode = 'alpha'")->execute([$tid]);

            $stmt = $pdo->prepare("SELECT id FROM teams WHERE tournament_id=?");
            $stmt->execute([$tid]);
            $tids = $stmt->fetchAll(PDO::FETCH_COLUMN);
            $N = count($tids);
            if ($N < 2) throw new Exception("Need at least 2 teams.");

            shuffle($tids);
            $pdo->prepare("DELETE FROM matches WHERE tournament_id=?")->execute([$tid]);

            // Next power of 2
            $P = 1; while ($P < $N) $P *= 2;
            $byes        = $P - $N;
            $total_rounds = (int)log($P, 2);

            $ins = $pdo->prepare("INSERT INTO matches (tournament_id,round,match_number,team1_id,team2_id,status,winner_id) VALUES (?,?,?,?,?,?,?)");

            $r1_matches = $P / 2;
            $teams_assigned = 0;
            $next_round_slots = [];
            
            // Generate full binary tree for Round 1
            for ($mn = 1; $mn <= $r1_matches; $mn++) {
                if ($byes > 0) {
                    $t1 = $tids[$teams_assigned++];
                    $t2 = null;
                    $status = 'completed';
                    $winner = $t1;
                    $byes--;
                } else {
                    $t1 = $tids[$teams_assigned++];
                    $t2 = $tids[$teams_assigned++];
                    $status = 'pending';
                    $winner = null;
                }
                $ins->execute([$tid, 1, $mn, $t1, $t2, $status, $winner]);
                $next_round_slots[] = $winner;
            }

            // Generate subsequent rounds
            for ($r = 2; $r <= $total_rounds; $r++) {
                $cnt = $P / pow(2, $r);
                $new_next_round_slots = [];
                for ($mn = 1; $mn <= $cnt; $mn++) {
                    $t1 = $next_round_slots[($mn-1)*2];
                    $t2 = $next_round_slots[($mn-1)*2 + 1];
                    $ins->execute([$tid, $r, $mn, $t1, $t2, 'pending', null]);
                    $new_next_round_slots[] = null;
                }
                $next_round_slots = $new_next_round_slots;
            }

            $pdo->commit();
            echo json_encode(["status"=>"success","total_rounds"=>$total_rounds,"teams"=>$N]);
        } catch (Exception $e) {
            $pdo->rollBack();
            echo json_encode(["status"=>"error","message"=>$e->getMessage()]);
        }
        break;

    case 'undo_bracket':
        enforce(['admin']);
        $data = json_decode(file_get_contents('php://input'), true);
        $tid  = $data['tournament_id'] ?? null;
        if (!$tid) { echo json_encode(["status"=>"error","message"=>"Missing tournament ID"]); exit; }

        try {
            $pdo->beginTransaction();
            $pdo->prepare("DELETE FROM matches WHERE tournament_id = ?")->execute([$tid]);
            $pdo->prepare("UPDATE tournaments SET status = 'signing_up' WHERE id = ? AND mode = 'alpha'")->execute([$tid]);
            $pdo->commit();
            echo json_encode(["status"=>"success","message"=>"Bracket removed. Registrations remain open."]);
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            echo json_encode(["status"=>"error","message"=>$e->getMessage()]);
        }
        break;

    case 'get_bracket':
        $tid = $_GET['tournament_id'] ?? null;
        if (!$tid) { echo json_encode(["status"=>"error","message"=>"Missing tournament ID"]); exit; }
        try {
            ensureMatchNumberColumn($pdo);
            $stmt = $pdo->prepare("
                SELECT m.id, m.round, m.match_number, m.team1_score, m.team2_score,
                       m.winner_id, m.status,
                       t1.id AS t1_id, t1.name AS t1_name,
                       t2.id AS t2_id, t2.name AS t2_name
                FROM matches m
                LEFT JOIN teams t1 ON m.team1_id = t1.id
                LEFT JOIN teams t2 ON m.team2_id = t2.id
                WHERE m.tournament_id = ?
                ORDER BY m.round ASC, m.match_number ASC
            ");
            $stmt->execute([$tid]);
            $rows = $stmt->fetchAll();

            $rounds = []; $max_r = 0;
            foreach ($rows as $m) {
                $r = (int)$m['round'];
                $max_r = max($max_r, $r);
                $rounds[$r][] = [
                    'id'      => (int)$m['id'],
                    'mn'      => (int)$m['match_number'],
                    'team1'   => $m['t1_id'] ? ['id'=>$m['t1_id'],'name'=>$m['t1_name']] : null,
                    'team2'   => $m['t2_id'] ? ['id'=>$m['t2_id'],'name'=>$m['t2_name']] : null,
                    'winner'  => $m['winner_id'],
                    'score1'  => (int)$m['team1_score'],
                    'score2'  => (int)$m['team2_score'],
                    'status'  => $m['status'],
                ];
            }
            ksort($rounds);

            $hasByes = false;
            if (isset($rounds[1])) {
                foreach ($rounds[1] as $m) {
                    if (!$m['team1'] || !$m['team2']) {
                        $hasByes = true;
                        break;
                    }
                }
            }

            $labels = [];
            for ($r = 1; $r <= $max_r; $r++) {
                $rem = $max_r - $r;
                if ($r === 1 && $hasByes) {
                    $labels[$r] = '⚡ Extra Matches';
                } elseif ($rem === 0) {
                    $labels[$r] = '🏆 Final';
                } elseif ($rem === 1) {
                    $labels[$r] = 'Semi-Final';
                } elseif ($rem === 2) {
                    $labels[$r] = 'Quarter-Final';
                } elseif ($rem === 3) {
                    $labels[$r] = 'Round of 16';
                } else {
                    $labels[$r] = "Round $r";
                }
            }

            echo json_encode([
                "status"       => "success",
                "total_rounds" => $max_r,
                "rounds"       => array_values($rounds),
                "round_labels" => $labels,
            ]);
        } catch (Exception $e) {
            echo json_encode(["status"=>"error","message"=>$e->getMessage()]);
        }
        break;

    case 'execute_draft':
        enforce(['admin']);
        $data = json_decode(file_get_contents('php://input'), true);
        $tid = $data['tournament_id'] ?? null;

        try {
            $pdo->beginTransaction();

            $t_info_st = $pdo->prepare("SELECT mode, name, team_size FROM tournaments WHERE id = ?");
            $t_info_st->execute([$tid]);
            $t_info = $t_info_st->fetch();
            if (!$t_info) throw new Exception("Tournament not found.");
            
            $team_size = (int)($t_info['team_size'] ?? 7);

            if (!in_array($t_info['mode'], ['alpha', 'beta'])) {
                throw new Exception("Drafting is only supported for Alpha and Beta tournaments.");
            }

            $teams_created = autoFormAlphaTeams($pdo, $tid, $team_size);
            if ($teams_created < 1) {
                throw new Exception("Not enough balanced players to form a team. Each team needs 1 GK and " . ($team_size - 1) . " field players.");
            }

            $pool_st = $pdo->prepare("
                SELECT COUNT(*)
                FROM team_roster tr
                WHERE tr.tournament_id = ? AND tr.team_id IS NULL
            ");
            $pool_st->execute([$tid]);
            $subs_count = (int)$pool_st->fetchColumn();

            $pdo->commit();
            echo json_encode([
                "status" => "success",
                "teams_created" => $teams_created,
                "substitutes_count" => $subs_count,
            ]);
        } catch(Exception $e) {
            $pdo->rollBack();
            echo json_encode(["status" => "error", "message" => $e->getMessage()]);
        }
        break;

    case 'undo_beta_draft':
        enforce(['admin']);
        $data = json_decode(file_get_contents('php://input'), true);
        $tid = $data['tournament_id'] ?? null;
        if (!$tid) { echo json_encode(["status"=>"error","message"=>"Missing tournament ID"]); exit; }

        try {
            $pdo->beginTransaction();

            $t_st = $pdo->prepare("SELECT mode FROM tournaments WHERE id = ?");
            $t_st->execute([$tid]);
            $tourn = $t_st->fetch();
            if (!$tourn || !in_array($tourn['mode'], ['alpha', 'beta'])) {
                throw new Exception("Invalid tournament mode for beta draft undo.");
            }

            // Restore only players who belong to a Draft\_% team back to the waitlist
            $pdo->prepare("UPDATE team_roster SET team_id = NULL, is_sub = 0 WHERE tournament_id = ? AND team_id IN (SELECT id FROM teams WHERE name LIKE 'Draft_%')")->execute([$tid]);

            // To safely undo draft teams bracket presence, we must clear matches if they exist.
            $pdo->prepare("DELETE FROM matches WHERE tournament_id = ?")->execute([$tid]);
            
            // Delete ONLY the dynamically generated teams
            $pdo->prepare("DELETE FROM teams WHERE tournament_id = ? AND name LIKE 'Draft_%'")->execute([$tid]);

            $pdo->commit();
            echo json_encode(["status"=>"success","message"=>"Beta draft undone. Manually registered teams remain safely intact."]);
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            echo json_encode(["status"=>"error","message"=>$e->getMessage()]);
        }
        break;

    case 'delete_tournament':
        enforce(['admin']);
        $data = json_decode(file_get_contents('php://input'), true);
        $tid  = $data['tournament_id'] ?? null;
        if (!$tid) { echo json_encode(["status" => "error", "message" => "Missing tournament ID"]); exit; }

        try {
            $pdo->beginTransaction();

            // 1. Collect player IDs in this tournament who are anonymous (user_id IS NULL)
            // and are ONLY registered in this tournament.
            $pst = $pdo->prepare("
                SELECT tr.player_id 
                FROM team_roster tr
                JOIN players p ON tr.player_id = p.id
                WHERE tr.tournament_id = ? AND p.user_id IS NULL
                AND NOT EXISTS (
                    SELECT 1 FROM team_roster tr2 
                    WHERE tr2.player_id = tr.player_id AND tr2.tournament_id != ?
                )
            ");
            $pst->execute([$tid, $tid]);
            $anon_player_ids = $pst->fetchAll(PDO::FETCH_COLUMN);

            // 2. Delete the tournament. 
            // Database CASCADE will handle: matches, match_goals, teams, team_roster.
            $del = $pdo->prepare("DELETE FROM tournaments WHERE id = ?");
            $del->execute([$tid]);

            // 3. Delete the collected anonymous players
            if (!empty($anon_player_ids)) {
                $ph = implode(',', array_fill(0, count($anon_player_ids), '?'));
                $pdo->prepare("DELETE FROM players WHERE id IN ($ph)")->execute($anon_player_ids);
            }

            $pdo->commit();
            echo json_encode(["status" => "success", "message" => "Tournament and all related data deleted successfully."]);
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            echo json_encode(["status" => "error", "message" => $e->getMessage()]);
        }
        break;

    case 'get_teams':
        // Admin: get all registered teams + their full roster for a tournament
        $tid = $_GET['tournament_id'] ?? null;
        if (!$tid) { echo json_encode(["status"=>"error","message"=>"Missing tournament ID"]); exit; }
        try {
            $teams_st = $pdo->prepare("SELECT id, name FROM teams WHERE tournament_id = ? ORDER BY id ASC");
            $teams_st->execute([$tid]);
            $teams = $teams_st->fetchAll();
            foreach ($teams as &$t) {
                $pst = $pdo->prepare("
                    SELECT p.id, p.display_name, p.position
                    FROM team_roster tr
                    JOIN players p ON tr.player_id = p.id
                    WHERE tr.team_id = ? AND tr.tournament_id = ?
                    ORDER BY p.position ASC, p.display_name ASC
                ");
                $pst->execute([$t['id'], $tid]);
                $t['players'] = $pst->fetchAll();
            }
            echo json_encode(["status"=>"success", "teams"=>$teams]);
        } catch(Exception $e) {
            echo json_encode(["status"=>"error","message"=>$e->getMessage()]);
        }
        break;

    case 'remove_team':
        enforce(['admin']);
        $data = json_decode(file_get_contents('php://input'), true);
        $team_id = $data['team_id'] ?? null;
        $tid     = $data['tournament_id'] ?? null;
        if (!$team_id || !$tid) { echo json_encode(["status"=>"error","message"=>"Missing IDs"]); exit; }
        try {
            $pdo->beginTransaction();
            
            // 1. Check if team is in any active matches
            $chk = $pdo->prepare("SELECT COUNT(*) FROM matches WHERE tournament_id = ? AND (team1_id = ? OR team2_id = ?)");
            $chk->execute([$tid, $team_id, $team_id]);
            if ($chk->fetchColumn() > 0) {
                throw new Exception("Cannot remove team: It is already part of the bracket matches. Undo bracket first.");
            }

            // 2. Collect player IDs created as anonymous team players (no user account)
            $pst = $pdo->prepare("SELECT player_id FROM team_roster WHERE team_id = ? AND tournament_id = ?");
            $pst->execute([$team_id, $tid]);
            $player_ids = $pst->fetchAll(PDO::FETCH_COLUMN);

            // 3. Remove roster entries
            $pdo->prepare("DELETE FROM team_roster WHERE team_id = ? AND tournament_id = ?")->execute([$team_id, $tid]);

            // 4. Remove anonymous players only
            if (!empty($player_ids)) {
                $ph = implode(',', array_fill(0, count($player_ids), '?'));
                // Use a subquery to avoid complex IN clauses on some SQL versions if necessary, but this is fine for MySQL 8
                $pdo->prepare("DELETE FROM players WHERE id IN ($ph) AND user_id IS NULL")->execute($player_ids);
            }

            // 5. Remove the team itself
            $pdo->prepare("DELETE FROM teams WHERE id = ? AND tournament_id = ?")->execute([$team_id, $tid]);

            $pdo->commit();
            echo json_encode(["status"=>"success","message"=>"Team removed."]);
        } catch(Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            echo json_encode(["status"=>"error","message"=>$e->getMessage()]);
        }
        break;

    case 'get_waitlist':
        // Admin: get all individually registered players waiting for Beta draft
        $tid = $_GET['tournament_id'] ?? null;
        if (!$tid) { echo json_encode(["status"=>"error","message"=>"Missing tournament ID"]); exit; }
        try {
            $stmt = $pdo->prepare("
                SELECT p.id, p.display_name, p.position,
                       COALESCE(u.username, '(no account)') AS username
                FROM team_roster tr
                JOIN players p ON tr.player_id = p.id
                LEFT JOIN users u ON p.user_id = u.id
                WHERE tr.tournament_id = ? AND tr.team_id IS NULL
                ORDER BY p.position ASC, p.display_name ASC
            ");
            $stmt->execute([$tid]);
            $players = $stmt->fetchAll();
            // Count GKs
            $gk_count = count(array_filter($players, fn($p) => $p['position'] === 'GK'));
            echo json_encode(["status"=>"success","players"=>$players,"gk_count"=>$gk_count]);
        } catch(Exception $e) {
            echo json_encode(["status"=>"error","message"=>$e->getMessage()]);
        }
        break;

    case 'calculate_chaos':
        $data = json_decode(file_get_contents('php://input'), true);
        $stakes = $data['stakes'] ?? []; 
        $prize_pool = $data['prize_pool'] ?? 0;

        $total_team_bet = array_sum($stakes);
        if ($total_team_bet <= 0 || $prize_pool <= 0) {
            echo json_encode(["status" => "error", "message" => "Invalid stakes or prize pool."]);
            exit;
        }

        $distribution = [];
        foreach ($stakes as $player => $bet) {
            $percentage = ($bet / $total_team_bet);
            $distribution[$player] = [
                "bet" => $bet,
                "percentage" => round($percentage * 100, 2) . '%',
                "payout" => round($percentage * $prize_pool, 2)
            ];
        }

        echo json_encode(["status" => "success", "total_bet" => $total_team_bet, "prize_pool" => $prize_pool, "distribution" => $distribution]);
        break;
}

// End of file
