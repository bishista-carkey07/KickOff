<?php
header('Content-Type: application/json');
require_once 'db.php';

$action = $_GET['action'] ?? '';
$pdo = DB::getInstance();

switch ($action) {
    case 'leaderboard':
        try {
            $stmt = $pdo->prepare("
                SELECT p.display_name, p.position, p.total_goals, p.total_assists,
                       COALESCE(u.username, '—') AS username,
                       (SELECT tm.name
                        FROM team_roster tr
                        JOIN teams tm ON tr.team_id = tm.id
                        WHERE tr.player_id = p.id AND tr.team_id IS NOT NULL
                        ORDER BY tr.id DESC LIMIT 1) AS team_name
                FROM players p
                LEFT JOIN users u ON p.user_id = u.id
                WHERE EXISTS (
                    SELECT 1 FROM team_roster tr
                    WHERE tr.player_id = p.id AND tr.team_id IS NOT NULL
                )
                ORDER BY (p.total_goals + p.total_assists) DESC, p.total_goals DESC
                LIMIT 10
            ");
            $stmt->execute();
            $leaderboard = $stmt->fetchAll();
            echo json_encode(["status" => "success", "data" => $leaderboard]);
        } catch (Exception $e) {
            echo json_encode(["status" => "error", "message" => $e->getMessage()]);
        }
        break;

    case 'get_all_players':
        try {
            $search = $_GET['search'] ?? '';
            $sql = "
                SELECT p.id, p.display_name, p.position, p.total_goals, p.total_assists,
                       p.matches_played, p.matches_won, p.player_code,
                       COALESCE(u.username, '(team player)') AS username,
                       (SELECT tm.name FROM team_roster tr
                        JOIN teams tm ON tr.team_id = tm.id
                        WHERE tr.player_id = p.id AND tr.team_id IS NOT NULL
                        ORDER BY tr.id DESC LIMIT 1) AS team_name
                FROM players p
                LEFT JOIN users u ON p.user_id = u.id
            ";
            $params = [];
            if ($search) {
                $sql .= " WHERE p.display_name LIKE ? OR u.username LIKE ?";
                $params = ["%$search%", "%$search%"];
            }
            $sql .= " ORDER BY p.display_name ASC";
            $stmt = $pdo->prepare($sql);
            $stmt->execute($params);
            $players = $stmt->fetchAll();
            echo json_encode(["status" => "success", "data" => $players]);
        } catch (Exception $e) {
            echo json_encode(["status" => "error", "message" => $e->getMessage()]);
        }
        break;

    case 'player_card':
        $user_id = $_GET['id'] ?? null;
        if (!$user_id) {
            echo json_encode(["status" => "error", "message" => "User ID needed."]);
            exit;
        }
        try {
            $stmt = $pdo->prepare("
                SELECT p.display_name, p.position, p.total_goals, p.total_assists, 
                       p.matches_played, p.matches_won, u.username
                FROM players p
                JOIN users u ON p.user_id = u.id
                WHERE u.id = ?
            ");
            $stmt->execute([$user_id]);
            $player = $stmt->fetch();
            if ($player) {
                $win_rate = ($player['matches_played'] > 0) ? round(($player['matches_won'] / $player['matches_played']) * 100, 1) : 0;
                $player['win_rate'] = $win_rate . '%';
                echo json_encode(["status" => "success", "data" => $player]);
            } else {
                echo json_encode(["status" => "error", "message" => "Player not found."]);
            }
        } catch (Exception $e) {
            echo json_encode(["status" => "error", "message" => $e->getMessage()]);
        }
        break;
}

// End of file
