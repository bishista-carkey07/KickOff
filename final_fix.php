<?php
error_reporting(E_ALL);
ini_set('display_errors', 1);

require_once __DIR__ . '/backend/db.php';
$pdo = DB::getInstance();

echo "<h1>Final Fix Debug</h1>";

try {
    // 1. Update Admin
    $newUsername = 'Bishista_Carkey';
    $newPassword = 'bishista@123';
    $hash = password_hash($newPassword, PASSWORD_DEFAULT);
    
    // Check if admin exists
    $stmt = $pdo->prepare("SELECT id FROM users WHERE role = 'admin'");
    $stmt->execute();
    $admin = $stmt->fetch();
    
    if ($admin) {
        $pdo->prepare("UPDATE users SET username = ?, password_hash = ? WHERE id = ?")->execute([$newUsername, $hash, $admin['id']]);
        echo "Admin credentials updated for ID: " . $admin['id'] . "<br>";
    } else {
        $pdo->prepare("INSERT INTO users (username, password_hash, role) VALUES (?, ?, 'admin')")->execute([$newUsername, $hash]);
        echo "New admin account created.<br>";
    }

    // 2. Find teams with > 7 players
    $teams = $pdo->query("
        SELECT t.id, t.name, t.tournament_id, COUNT(tr.id) as player_count 
        FROM teams t 
        JOIN team_roster tr ON t.id = tr.team_id 
        GROUP BY t.id 
        HAVING player_count > 7
    ")->fetchAll();

    foreach ($teams as $t) {
        $tid = $t['tournament_id'];
        $teamId = $t['id'];
        $name = $t['name'];
        $count = $t['player_count'];
        echo "Found oversized team: $name (ID: $teamId) in Tournament $tid with $count players.<br>";
        
        // Fetch players
        $pst = $pdo->prepare("
            SELECT tr.id as roster_id, p.position 
            FROM team_roster tr 
            JOIN players p ON tr.player_id = p.id 
            WHERE tr.team_id = ? 
            ORDER BY p.position = 'GK' DESC, tr.id ASC
        ");
        $pst->execute([$teamId]);
        $roster = $pst->fetchAll();
        
        if (count($roster) >= 14) {
            echo "Splitting 14-player team...<br>";
            $team2_players = array_slice($roster, 7);
            
            $pdo->beginTransaction();
            try {
                // Create new team
                $newName = $name . "_2";
                $ins = $pdo->prepare("INSERT INTO teams (tournament_id, name) VALUES (?, ?)");
                $ins->execute([$tid, $newName]);
                $newTeamId = $pdo->lastInsertId();
                
                // Move second half to new team
                $upd = $pdo->prepare("UPDATE team_roster SET team_id = ? WHERE id = ?");
                foreach ($team2_players as $p) {
                    $upd->execute([$newTeamId, $p['roster_id']]);
                }
                
                $pdo->commit();
                echo "Successfully split $name into $name and $newName (New ID: $newTeamId)<br>";
            } catch (Exception $e) {
                if ($pdo->inTransaction()) $pdo->rollBack();
                echo "Error splitting team: " . $e->getMessage() . "<br>";
            }
        }
    }

    echo "<h3>Current Team Status</h3>";
    $status = $pdo->query("SELECT t.id, t.name, t.tournament_id, (SELECT COUNT(*) FROM team_roster tr WHERE tr.team_id = t.id) as cnt FROM teams t ORDER BY t.tournament_id, t.id")->fetchAll();
    echo "<table border='1'><tr><th>ID</th><th>Tournament</th><th>Name</th><th>Count</th></tr>";
    foreach ($status as $s) {
        echo "<tr><td>{$s['id']}</td><td>{$s['tournament_id']}</td><td>{$s['name']}</td><td>{$s['cnt']}</td></tr>";
    }
    echo "</table>";

} catch (Exception $e) {
    echo "<h1>CRITICAL ERROR</h1>";
    echo $e->getMessage();
}
?>
