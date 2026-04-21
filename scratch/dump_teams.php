<?php
require_once 'backend/db.php';
$pdo = DB::getInstance();
$teams = $pdo->query("SELECT * FROM teams")->fetchAll(PDO::FETCH_ASSOC);
echo json_encode($teams, JSON_PRETTY_PRINT);
