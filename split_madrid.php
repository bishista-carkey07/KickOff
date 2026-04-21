<?php
require_once __DIR__ . '/backend/db.php';
$pdo = DB::getInstance();

echo "<pre>";

// 1. Cleanup: Remove empty "Madrid B_B" teams
$pdo->exec("DELETE FROM teams WHERE name = 'Madrid B_B' AND tournament_id = 2");
echo "Cleaned up old Madrid B_B teams.\n";

// 2. Target Madrid B (ID 10) in Tournament 2
$teamId = 10;
$tid = 2;

// Fetch all players for this team
$stmt = $pdo->prepare("
    SELECT tr.id as roster_id, p.display_name, p.position 
    FROM team_roster tr 
    JOIN players p ON tr.player_id = p.id 
    WHERE tr.team_id = ? AND tr.tournament_id = ?
    ORDER BY p.position = 'GK' DESC, tr.id ASC
");
$stmt->execute([$teamId, $tid]);
$players = $stmt->fetchAll();

echo "Found " . count($players) . " players in Madrid B.\n";

if (count($players) >= 14) {
    // Split into 7 and 7
    $team1_roster_ids = [];
    $team2_roster_ids = [];
    
    // Attempt to balance GKs
    $gks = array_filter($players, fn($p) => $p['position'] === 'GK');
    $field = array_filter($players, fn($p) => $p['position'] !== 'GK');
    
    $gks = array_values($gks);
    $field = array_values($field);
    
    echo "GKs: " . count($gks) . ", Field: " . count($field) . "\n";
    
    // Team 1 gets the first GK and first 6 field players
    if (count($gks) > 0) $team1_roster_ids[] = $gks[0]['roster_id'];
    for ($i = 0; $i < 6 && $i < count($field); $i++) {
        $team1_roster_ids[] = $field[$i]['roster_id'];
    }
    
    // Team 2 gets the second GK (if exists) and next field players
    if (count($gks) > 1) $team2_roster_ids[] = $gks[1]['roster_id'];
    else if (count($field) > 6) $team2_roster_ids[] = $field[6]['roster_id']; // fallback if next field is available
    
    // Fill Team 2 to 7 players
    $start_field = (count($gks) > 1) ? 6 : 7;
    for ($i = $start_field; $i < count($field); $i++) {
        if (count($team2_roster_ids) < 7) {
            $team2_roster_ids[] = $field[$i]['roster_id'];
        }
    }
    
    // Any remaining players (if count > 14)
    // For now let's just make sure Team 2 has 7. 
    
    echo "Team 1 target roster IDs: " . implode(',', $team1_roster_ids) . "\n";
    echo "Team 2 target roster IDs: " . implode(',', $team2_roster_ids) . "\n";
    
    if (count($team2_roster_ids) > 0) {
        $pdo->beginTransaction();
        try {
            // Create New Team
            $ins = $pdo->prepare("INSERT INTO teams (tournament_id, name) VALUES (?, 'Madrid_Draft_2')");
            $ins->execute([$tid]);
            $newTeamId = $pdo->lastInsertId();
            echo "Created new team 'Madrid_Draft_2' with ID $newTeamId\n";
            
            // Move players
            $upd = $pdo->prepare("UPDATE team_roster SET team_id = ? WHERE id = ?");
            foreach ($team2_roster_ids as $rid) {
                $upd->execute([$newTeamId, $rid]);
                echo "Moved roster $rid to team $newTeamId\n";
            }
            
            $pdo->commit();
            echo "SUCCESS: Team split completed.\n";
        } catch (Exception $e) {
            $pdo->rollBack();
            echo "ERROR: " . $e->getMessage() . "\n";
        }
    }
} else {
    echo "Team doesn't have 14 players. Current count: " . count($players) . "\n";
}

// Final Check
$final = $pdo->query("SELECT t.name, COUNT(tr.id) as cnt FROM teams t LEFT JOIN team_roster tr ON t.id = tr.team_id WHERE t.tournament_id = 2 GROUP BY t.id")->fetchAll();
foreach ($final as $f) {
    echo "Team: {$f['name']} - Count: {$f['cnt']}\n";
}

echo "</pre>";
?>
