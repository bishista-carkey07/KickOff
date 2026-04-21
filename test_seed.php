<?php
require_once __DIR__ . '/backend/db.php';

$pdo = DB::getInstance();

// Clear existing test data
$pdo->exec("SET FOREIGN_KEY_CHECKS = 0;");
$pdo->exec("TRUNCATE TABLE matches;");
$pdo->exec("TRUNCATE TABLE team_roster;");
$pdo->exec("TRUNCATE TABLE teams;");
$pdo->exec("TRUNCATE TABLE players;");
$pdo->exec("TRUNCATE TABLE tournaments;");
$pdo->exec("SET FOREIGN_KEY_CHECKS = 1;");

echo "Tables truncated.\n";

// 1. Create Alpha Tournament
$pdo->exec("INSERT INTO tournaments (id, name, mode, status) VALUES (1, 'Alpha Test 5 Teams', 'alpha', 'signing_up');");

// Insert 5 Alpha Teams & Players
for ($t = 1; $t <= 5; $t++) {
    $pdo->exec("INSERT INTO teams (id, tournament_id, name) VALUES ($t, 1, 'Alpha Team $t');");
    for ($p = 1; $p <= 7; $p++) {
        $pos = ($p == 1) ? 'GK' : 'MF';
        $pName = "A_T" . $t . "_P" . $p;
        $pdo->exec("INSERT INTO players (display_name, position, player_code) VALUES ('$pName', '$pos', 'A$t$p');");
        $pid = $pdo->lastInsertId();
        $pdo->exec("INSERT INTO team_roster (tournament_id, team_id, player_id) VALUES (1, $t, $pid);");
    }
}

// 2. Create Beta Tournament
$pdo->exec("INSERT INTO tournaments (id, name, mode, status) VALUES (2, 'Beta Test 5 Teams (Waitlist)', 'beta', 'signing_up');");

// Insert 35 Players (5 teams * 7 players) into Beta Waitlist
for ($p = 1; $p <= 35; $p++) {
    $pos = ($p <= 5) ? 'GK' : 'FW'; // Need at least 5 GKs for 5 teams
    $pName = "B_P" . $p;
    $pdo->exec("INSERT INTO players (display_name, position, player_code) VALUES ('$pName', '$pos', 'B$p');");
    $pid = $pdo->lastInsertId();
    $pdo->exec("INSERT INTO team_roster (tournament_id, player_id, team_id, is_sub) VALUES (2, $pid, NULL, 0);");
}

echo "Seed data inserted successfully.\n";

?>
