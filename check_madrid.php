<?php
require_once __DIR__ . '/backend/db.php';
$pdo = DB::getInstance();

echo "<pre>";

// Check Madrid B (id=10) players in detail
$players = $pdo->query("
    SELECT tr.id AS roster_id, tr.player_id, tr.team_id, p.display_name, p.position
    FROM team_roster tr
    JOIN players p ON tr.player_id = p.id
    WHERE tr.team_id = 10
    ORDER BY tr.id ASC
")->fetchAll();

echo "Madrid B (team_id=10) has " . count($players) . " roster entries:\n";
foreach ($players as $p) {
    echo "  roster_id={$p['roster_id']} player_id={$p['player_id']} team_id={$p['team_id']} name={$p['display_name']} pos={$p['position']}\n";
}

// Check tournament_id for Madrid B players
echo "\nAll team_roster rows for tournament_id=2:\n";
$all = $pdo->query("
    SELECT tr.id, tr.team_id, tr.player_id, tr.tournament_id, p.display_name, p.position
    FROM team_roster tr
    JOIN players p ON tr.player_id = p.id
    WHERE tr.tournament_id = 2
    ORDER BY tr.team_id ASC, tr.id ASC
")->fetchAll();
foreach ($all as $r) {
    echo "  roster_id={$r['id']} team_id={$r['team_id']} player_id={$r['player_id']} name={$r['display_name']} pos={$r['position']}\n";
}

echo "</pre>";
?>
