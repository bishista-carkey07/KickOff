<?php
// Fix admin credentials and split the 14-member Beta team
if (session_status() !== PHP_SESSION_ACTIVE) session_start();
require_once __DIR__ . '/backend/db.php';

$pdo = DB::getInstance();
$output = [];

// ─── 1. Change admin password ───────────────────────────────────────
$newUsername = 'Bishista_Carkey';
$newPassword = 'bishista@123';
$newHash = password_hash($newPassword, PASSWORD_DEFAULT);

// Get current admin user
$adminStmt = $pdo->prepare("SELECT id, username FROM users WHERE role = 'admin' LIMIT 1");
$adminStmt->execute();
$admin = $adminStmt->fetch();

if ($admin) {
    $upd = $pdo->prepare("UPDATE users SET username = ?, password_hash = ? WHERE id = ?");
    $upd->execute([$newUsername, $newHash, $admin['id']]);
    $output[] = "✅ Admin credentials updated. Old username: '{$admin['username']}' → New: '{$newUsername}'";
} else {
    // No admin exists yet — insert one
    $ins = $pdo->prepare("INSERT INTO users (username, password_hash, role) VALUES (?, ?, 'admin')");
    $ins->execute([$newUsername, $newHash]);
    $output[] = "✅ Admin account created: '{$newUsername}'";
}

// ─── 2. Find and split the 14-member team from Beta ─────────────────
// Find teams with more than 7 players that originated from Beta draft
$bigTeams = $pdo->query("
    SELECT t.id AS team_id, t.name AS team_name, t.tournament_id,
           COUNT(tr.player_id) AS player_count
    FROM teams t
    JOIN team_roster tr ON t.id = tr.team_id
    GROUP BY t.id, t.name, t.tournament_id
    HAVING COUNT(tr.player_id) >= 14
")->fetchAll();

if (empty($bigTeams)) {
    // Also check for teams with > 7 players
    $bigTeams = $pdo->query("
        SELECT t.id AS team_id, t.name AS team_name, t.tournament_id,
               COUNT(tr.player_id) AS player_count
        FROM teams t
        JOIN team_roster tr ON t.id = tr.team_id
        GROUP BY t.id, t.name, t.tournament_id
        HAVING COUNT(tr.player_id) > 7
    ")->fetchAll();
}

if (empty($bigTeams)) {
    $output[] = "ℹ️ No teams with 14+ players found. Checking all team sizes...";
    
    // Show all teams with their counts
    $allTeams = $pdo->query("
        SELECT t.id, t.name, t.tournament_id, COUNT(tr.player_id) AS cnt
        FROM teams t
        LEFT JOIN team_roster tr ON t.id = tr.team_id
        GROUP BY t.id, t.name, t.tournament_id
        ORDER BY cnt DESC
    ")->fetchAll();
    
    foreach ($allTeams as $t) {
        $output[] = "  Team '{$t['name']}' (id={$t['id']}, tourn={$t['tournament_id']}): {$t['cnt']} players";
    }
} else {
    foreach ($bigTeams as $bt) {
        $teamId = $bt['team_id'];
        $teamName = $bt['team_name'];
        $tid = $bt['tournament_id'];
        $count = $bt['player_count'];
        
        $output[] = "Found oversized team: '{$teamName}' with {$count} players in tournament {$tid}";
        
        // Fetch all players
        $players = $pdo->prepare("
            SELECT tr.id AS roster_id, tr.player_id, p.position
            FROM team_roster tr
            JOIN players p ON tr.player_id = p.id
            WHERE tr.team_id = ? AND tr.tournament_id = ?
            ORDER BY tr.id ASC
        ");
        $players->execute([$teamId, $tid]);
        $allPlayers = $players->fetchAll();
        
        // Split: GKs go first, then field players
        $gks = array_values(array_filter($allPlayers, fn($p) => $p['position'] === 'GK'));
        $field = array_values(array_filter($allPlayers, fn($p) => $p['position'] !== 'GK'));
        
        $output[] = "  GKs: " . count($gks) . ", Field: " . count($field);
        
        if (count($gks) < 2) {
            $output[] = "  ⚠️ Not enough GKs to split into two valid teams (need 2 GKs).";
            $output[] = "  Splitting equally: first 7 stay, remaining go to new team.";
            
            // Just split by first 7 vs rest
            $team1Players = array_slice($allPlayers, 0, 7);
            $team2Players = array_slice($allPlayers, 7);
        } else {
            // Proper split: each team gets 1 GK + 6 field
            $team1Players = [$gks[0]];
            for ($i = 0; $i < min(6, count($field)); $i++) {
                $team1Players[] = $field[$i];
            }
            
            $team2Players = [$gks[1]];
            for ($i = 6; $i < count($field); $i++) {
                $team2Players[] = $field[$i];
            }
            // Add remaining GKs to team2
            for ($i = 2; $i < count($gks); $i++) {
                $team2Players[] = $gks[$i];
            }
        }
        
        $pdo->beginTransaction();
        try {
            // Determine new team names
            $newTeam2Name = $teamName . '_B';
            
            // Create new team for the second half
            $insTeam = $pdo->prepare("INSERT INTO teams (tournament_id, name) VALUES (?, ?)");
            $insTeam->execute([$tid, $newTeam2Name]);
            $newTeamId = $pdo->lastInsertId();
            
            // Move the team2Players to the new team
            $updRoster = $pdo->prepare("UPDATE team_roster SET team_id = ? WHERE id = ?");
            foreach ($team2Players as $p) {
                $updRoster->execute([$newTeamId, $p['roster_id']]);
            }
            
            $pdo->commit();
            $output[] = "  ✅ Split done! '{$teamName}' ({$bt['player_count']} players) → '{$teamName}' (" . count($team1Players) . " players) + '{$newTeam2Name}' (" . count($team2Players) . " players)";
        } catch (Exception $e) {
            $pdo->rollBack();
            $output[] = "  ❌ Error splitting team: " . $e->getMessage();
        }
    }
}

echo "<pre style='font-family:monospace; background:#1e293b; color:#00f5a0; padding:20px; border-radius:8px;'>";
echo implode("\n", $output);
echo "\n\n<strong>Done! You can delete this file now.</strong>";
echo "</pre>";
?>
