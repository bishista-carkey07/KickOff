<?php
require_once __DIR__ . '/backend/db.php';
$pdo = DB::getInstance();

echo "<pre>";
$teamId = 10;
$players = $pdo->prepare("
    SELECT tr.*, p.display_name, p.position 
    FROM team_roster tr 
    JOIN players p ON tr.player_id = p.id 
    WHERE tr.team_id = ?
");
$players->execute([$teamId]);
$results = $players->fetchAll();

echo "Team ID $teamId (Madrid B) has " . count($results) . " roster entries:\n";
foreach ($results as $r) {
    echo "  roster_id={$r['id']} player_id={$r['player_id']} tourn_id={$r['tournament_id']} name={$r['display_name']} pos={$r['position']}\n";
}

// Check if these 14 players are the same 7 players registered twice?
$player_ids = array_column($results, 'player_id');
$unique_player_ids = array_unique($player_ids);
echo "\nUnique player IDs: " . count($unique_player_ids) . "\n";

echo "</pre>";
?>
