<?php
header('Content-Type: application/json');
require_once 'db.php';

$action = $_GET['action'] ?? '';
$pdo = DB::getInstance();

switch ($action) {
    case 'signup':
        $data = json_decode(file_get_contents('php://input'), true);
        $username = $data['username'] ?? '';
        $password = $data['password'] ?? '';
        $displayName = $data['display_name'] ?? '';
        $position = $data['position'] ?? 'FW';
        
        if (!$username || !$password || !$displayName) {
            echo json_encode(["status" => "error", "message" => "Missing fields"]);
            exit;
        }

        try {
            // Case-insensitive uniqueness check
            $stmt = $pdo->prepare("SELECT username FROM users WHERE LOWER(username) = LOWER(?)");
            $stmt->execute([$username]);
            $existing = $stmt->fetch();
            if ($existing) {
                $hint = (strtolower($existing['username']) === strtolower($username))
                    ? "Try changing at least one character (e.g. use uppercase/lowercase: '{$username}1' or '" . ucfirst(strtolower($username)) . "')." 
                    : "";
                echo json_encode(["status" => "error", "message" => "Username already taken. $hint"]);
                exit;
            }

            $pdo->beginTransaction();
            $hash = password_hash($password, PASSWORD_DEFAULT);
            $stmt = $pdo->prepare("INSERT INTO users (username, password_hash, role) VALUES (?, ?, 'player')");
            $stmt->execute([$username, $hash]);
            $userId = $pdo->lastInsertId();

            // Generate unique alphanumeric player code
            do {
                $code = 'KO' . strtoupper(substr(bin2hex(random_bytes(4)), 0, 8));
                $chk = $pdo->prepare("SELECT id FROM players WHERE player_code = ?");
                $chk->execute([$code]);
            } while ($chk->fetch());

            $stmt = $pdo->prepare("INSERT INTO players (user_id, display_name, position, player_code) VALUES (?, ?, ?, ?)");
            $stmt->execute([$userId, $displayName, $position, $code]);
            $pdo->commit();
            echo json_encode(["status" => "success"]);
        } catch (Exception $e) {
            $pdo->rollBack();
            echo json_encode(["status" => "error", "message" => "Server error: " . $e->getMessage()]);
        }
        break;

    case 'login':
        $data = json_decode(file_get_contents('php://input'), true);
        $username = $data['username'] ?? '';
        $password = $data['password'] ?? '';
        
        $stmt = $pdo->prepare("SELECT * FROM users WHERE username = ?");
        $stmt->execute([$username]);
        $user = $stmt->fetch();

        if ($user && password_verify($password, $user['password_hash'])) {
            $_SESSION['user_id'] = $user['id'];
            $_SESSION['role'] = $user['role'];
            $_SESSION['username'] = $user['username'];
            echo json_encode(["status" => "success", "role" => $user['role'], "username" => $username]);
        } else {
            echo json_encode(["status" => "error", "message" => "Invalid credentials"]);
        }
        break;

    case 'logout':
        session_destroy();
        echo json_encode(["status" => "success"]);
        break;

    case 'me':
        if (isset($_SESSION['user_id'])) {
            echo json_encode(["status" => "success", "username" => $_SESSION['username'], "role" => $_SESSION['role']]);
        } else {
            echo json_encode(["status" => "error", "message" => "Not logged in"]);
        }
        break;
}

// End of file
