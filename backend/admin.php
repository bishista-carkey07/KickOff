<?php
header('Content-Type: application/json');

// Ensure session is active before we read role from it
if (session_status() !== PHP_SESSION_ACTIVE) session_start();

require_once 'db.php';

// Guard: Only Admins can hit this endpoint
if (!isset($_SESSION['role']) || $_SESSION['role'] !== 'admin') {
    http_response_code(403);
    echo json_encode(["status" => "error", "message" => "Unauthorized access. Admin only."]);
    exit;
}

$action = $_GET['action'] ?? '';
$pdo = DB::getInstance();

switch ($action) {
    case 'assign_substitute':
        // Move a player from substitute pool to an active team via Drag Drop
        $data = json_decode(file_get_contents('php://input'), true);
        $player_id = $data['player_id'] ?? null;
        $team_id = $data['team_id'] ?? null; // If NULL, it means moving BACK to waitlist
        $tourn_id = $data['tournament_id'] ?? null;

        if (!$player_id || !$tourn_id) {
            echo json_encode(["status" => "error", "message" => "Missing IDs"]);
            exit;
        }

        try {
            $is_sub = ($team_id == null) ? 1 : 0;
            $stmt = $pdo->prepare("UPDATE team_roster SET team_id = ?, is_sub = ? WHERE player_id = ? AND tournament_id = ?");
            // If team_id is valid, we replace the `NULL` state in db.
            $stmt->execute([$team_id, $is_sub, $player_id, $tourn_id]);
            echo json_encode(["status" => "success", "message" => "Player successfully reassigned via Drag-and-Drop."]);
        } catch (Exception $e) {
            echo json_encode(["status" => "error", "message" => $e->getMessage()]);
        }
        break;

    case 'update_stats':
        // Admin sets absolute goals/assists for a player (overwrite, not increment)
        $data = json_decode(file_get_contents('php://input'), true);
        $player_id = $data['player_id'] ?? null;
        $goals   = isset($data['goals'])   ? (int)$data['goals']   : null;
        $assists = isset($data['assists']) ? (int)$data['assists'] : null;
        
        if (!$player_id) {
            echo json_encode(["status" => "error", "message" => "Missing Player ID"]);
            exit;
        }
        if ($goals === null || $assists === null) {
            echo json_encode(["status" => "error", "message" => "Goals and assists are required."]);
            exit;
        }
        if ($goals < 0 || $assists < 0) {
            echo json_encode(["status" => "error", "message" => "Values cannot be negative."]);
            exit;
        }

        try {
            // Verify the player exists first (rowCount() is unreliable when values are unchanged)
            $chk = $pdo->prepare("SELECT id FROM players WHERE id = ?");
            $chk->execute([$player_id]);
            if (!$chk->fetch()) {
                echo json_encode(["status" => "error", "message" => "Player not found."]);
                exit;
            }
            $stmt = $pdo->prepare("UPDATE players SET total_goals = ?, total_assists = ? WHERE id = ?");
            $stmt->execute([$goals, $assists, $player_id]);
            echo json_encode(["status" => "success", "message" => "Stats updated successfully!"]);
        } catch (Exception $e) {
            echo json_encode(["status" => "error", "message" => $e->getMessage()]);
        }
        break;
    case 'remove_player_from_team':
        $data = json_decode(file_get_contents('php://input'), true);
        $player_id = $data['player_id'] ?? null;
        if (!$player_id) {
            echo json_encode(["status" => "error", "message" => "Missing player ID"]);
            exit;
        }
        try {
            // Find the player's current team assignment
            $find = $pdo->prepare("SELECT team_id, tournament_id FROM team_roster WHERE player_id = ? AND team_id IS NOT NULL LIMIT 1");
            $find->execute([$player_id]);
            $roster = $find->fetch();

            if (!$roster) {
                echo json_encode(["status" => "error", "message" => "Player is not assigned to any team."]);
                exit;
            }

            $team_id  = $roster['team_id'];
            $tourn_id = $roster['tournament_id'];

            $pdo->beginTransaction();

            // Unlink the player from the team (move to waitlist)
            $pdo->prepare("UPDATE team_roster SET team_id = NULL, is_sub = 0 WHERE player_id = ? AND tournament_id = ?")->execute([$player_id, $tourn_id]);

            // Check remaining team size
            $count_st = $pdo->prepare("SELECT COUNT(*) FROM team_roster WHERE team_id = ? AND tournament_id = ?");
            $count_st->execute([$team_id, $tourn_id]);
            $remaining = (int)$count_st->fetchColumn();

            $msg = "Player removed from team.";
            if ($remaining < 7) {
                // Pull the first available waitlist player into the team
                $wait = $pdo->prepare("
                    SELECT tr.player_id FROM team_roster tr
                    WHERE tr.tournament_id = ? AND tr.team_id IS NULL AND tr.player_id != ?
                    ORDER BY tr.id ASC LIMIT 1
                ");
                $wait->execute([$tourn_id, $player_id]);
                $sub = $wait->fetch();
                if ($sub) {
                    $pdo->prepare("UPDATE team_roster SET team_id = ?, is_sub = 0 WHERE player_id = ? AND tournament_id = ?")
                        ->execute([$team_id, $sub['player_id'], $tourn_id]);
                    $msg = "Player removed. A waitlist player was automatically added to the team.";
                } else {
                    $msg = "Player removed. Team now has $remaining player(s) — no waitlist player available to fill the spot.";
                }
            }

            $pdo->commit();
            echo json_encode(["status" => "success", "message" => $msg]);
        } catch (Exception $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            echo json_encode(["status" => "error", "message" => $e->getMessage()]);
        }
        break;
}

// End of file
