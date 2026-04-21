<?php
require_once __DIR__ . '/backend/db.php';
$pdo = DB::getInstance();
$rows = $pdo->query("SELECT t.id, t.name, t.tournament_id, COUNT(tr.player_id) AS cnt FROM teams t LEFT JOIN team_roster tr ON t.id = tr.team_id GROUP BY t.id ORDER BY t.tournament_id, t.id")->fetchAll();
echo "<pre>";
foreach($rows as $r) {
    echo "Team id={$r['id']} name={$r['name']} tourn={$r['tournament_id']} players={$r['cnt']}\n";
}
// Also show admin user
$admin = $pdo->query("SELECT id, username, role FROM users WHERE role='admin'")->fetchAll();
echo "\nAdmin users:\n";
foreach ($admin as $a) echo "  id={$a['id']} username={$a['username']} role={$a['role']}\n";
echo "</pre>";
?>
