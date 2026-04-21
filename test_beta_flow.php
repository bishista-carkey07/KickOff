<?php
require 'backend/db.php';

$pdo = DB::getInstance();

// 1. Clean DB for test
$pdo->exec("SET FOREIGN_KEY_CHECKS = 0;");
$pdo->exec("TRUNCATE TABLE matches;");
$pdo->exec("TRUNCATE TABLE team_roster;");
$pdo->exec("TRUNCATE TABLE teams;");
$pdo->exec("TRUNCATE TABLE players;");
$pdo->exec("TRUNCATE TABLE tournaments;");
$pdo->exec("SET FOREIGN_KEY_CHECKS = 1;");

echo "Tables cleared.\n";

// 2. Create Alpha Tournament
$pdo->exec("INSERT INTO tournaments (id, name, mode, status) VALUES (1, 'Alpha Test For Beta Draft', 'alpha', 'signing_up');");

// 3. Register 14 Individuals exactly matching what Draft logic checks
// 14 players (2 GKs, 12 MFs) to form exactly 2 teams of 7
$ins_player = $pdo->prepare("INSERT INTO players (display_name, position, player_code) VALUES (?, ?, ?)");
$ins_roster = $pdo->prepare("INSERT INTO team_roster (tournament_id, player_id, is_sub) VALUES (1, ?, 0)");

for ($i = 1; $i <= 14; $i++) {
    $pos = ($i <= 2) ? 'GK' : 'MF';
    $name = "IndPlayer_$i";
    $ins_player->execute([$name, $pos, "IND_$i"]);
    $pid = $pdo->lastInsertId();
    $ins_roster->execute([$pid]);
}

echo "Registered 14 individual players to Alpha Tournament ID 1 waitlist.\n";

// 4. Hit the execute draft endpoint (simulate it)
require_once 'backend/tournament.php'; // wait, including it might echo JSON. Let's execute the logic directly.

$team_size = 7;
$tid = 1;

// Inline autoFormAlphaTeams basically:
$teams_created = 0;
$sub_upd = $pdo->prepare("UPDATE team_roster SET is_sub = 1 WHERE id = ?");
$upd = $pdo->prepare("UPDATE team_roster SET team_id = ? WHERE id = ?");
$ins_team = $pdo->prepare("INSERT INTO teams (tournament_id, name) VALUES (?, ?)");

while (true) {
    $pool_st = $pdo->prepare("SELECT tr.id, tr.player_id, p.position FROM team_roster tr JOIN players p ON tr.player_id = p.id WHERE tr.tournament_id = ? AND tr.team_id IS NULL ORDER BY tr.id ASC");
    $pool_st->execute([$tid]);
    $pool = $pool_st->fetchAll();

    if (count($pool) < $team_size) break;

    $gk_pool = array_values(array_filter($pool, fn($row) => $row['position'] === 'GK'));
    $field_pool = array_values(array_filter($pool, fn($row) => $row['position'] !== 'GK'));

    if (count($gk_pool) < 1 || count($field_pool) < ($team_size - 1)) break;

    $selected = [];
    $selected[] = array_shift($gk_pool);
    for ($i = 0; $i < $team_size - 1; $i++) {
        $selected[] = $field_pool[$i];
    }

    $ins_team->execute([$tid, 'Draft_' . ($teams_created + 1)]);
    $team_id = $pdo->lastInsertId();
    $teams_created++;

    foreach ($selected as $row) {
        $upd->execute([$team_id, $row['id']]);
    }
}

echo "Draft Executed. Teams created: $teams_created\n";

// 5. Verify the teams are in the correct tournament
$chk = $pdo->prepare("SELECT t.name, count(tr.id) as p_count FROM teams t JOIN team_roster tr ON t.id = tr.team_id WHERE t.tournament_id = ? GROUP BY t.id");
$chk->execute([$tid]);
$teams = $chk->fetchAll();

echo "Teams present in Alpha Tournament ID $tid:\n";
foreach ($teams as $t) {
    echo "- " . $t['name'] . " (Players: " . $t['p_count'] . ")\n";
}
