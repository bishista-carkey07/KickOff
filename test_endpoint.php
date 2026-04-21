<?php
require 'backend/db.php';
$pdo = DB::getInstance();

$_SESSION['role'] = 'admin';
$_GET['action'] = 'generate_bracket';

// mock input for create
$data = json_encode(['tournament_id' => 1]);
file_put_contents('php://memory', $data); // wait, php://input is read-only.
