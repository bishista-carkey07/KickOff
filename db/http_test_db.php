<?php
require_once __DIR__ . '/../backend/db.php';
$pdo = DB::getInstance();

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
header('Content-Type: application/json');
echo json_encode(["status" => "success", "count" => count($leaderboard), "data" => $leaderboard]);
