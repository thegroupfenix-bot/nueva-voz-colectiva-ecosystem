<?php
// Solo CLI, desde el directorio privado del dominio.
if (PHP_SAPI !== 'cli') exit;
function checkRole(bool $ok): void {
    if (!$ok) throw new RuntimeException('No se cumplen las condiciones de activación.');
}
try {
    checkRole(is_file('voluntariado.sqlite') && is_file('policy.sha256'));
    $policy = trim(file_get_contents('policy.sha256'));
    checkRole((bool)preg_match('/^[a-f0-9]{64}$/D', $policy));
    $email = strtolower(trim(readline('Correo confirmado: ')));
    checkRole((bool)filter_var($email, FILTER_VALIDATE_EMAIL));
    $db = new PDO('sqlite:voluntariado.sqlite', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    $db->beginTransaction();
    $query = $db->prepare("SELECT id,role,scope FROM users WHERE email=? AND policy=? AND
        (SELECT count(*) FROM users)=1 AND
        (SELECT count(*) FROM memberships WHERE user=users.id AND brand IN ('nvc','42') AND policy=?)=2");
    $query->execute([$email,$policy,$policy]);
    $user = $query->fetch(PDO::FETCH_ASSOC);
    $query->closeCursor();
    checkRole(!empty($user['id']));
    $id = $user['id'];
    if ($user['role'] === 'Voluntario') {
        checkRole(!$db->query("SELECT 1 FROM audit WHERE action='primer-superadministrador'")->fetchColumn());
        checkRole(trim(readline("Confirmar Superadministrador NVC y Somos 42 para $email (SI): ")) === 'SI');
        $update = $db->prepare("UPDATE users SET role='Superadministrador',scope='' WHERE id=? AND email=? AND role='Voluntario'");
        $update->execute([$id,$email]);
        checkRole($update->rowCount() === 1);
        $db->prepare("INSERT INTO audit(actor,action,target) VALUES('Hostinger CLI','primer-superadministrador',?)")->execute([$id]);
    }
    $query->execute([$email,$policy,$policy]);
    $after = $query->fetch(PDO::FETCH_ASSOC);
    checkRole($after && $after['id'] === $id && $after['role'] === 'Superadministrador' && $after['scope'] === '');
    $query->closeCursor();
    $db->commit();
    echo "Superadministrador confirmado en NVC y Somos 42. Vuelve a iniciar sesión.\n";
} catch (Throwable $e) {
    if (isset($db) && $db->inTransaction()) $db->rollBack();
    fwrite(STDERR, "Activación cancelada. Revisa cuenta, autorizaciones y directorio privado.\n");
    exit(1);
}
