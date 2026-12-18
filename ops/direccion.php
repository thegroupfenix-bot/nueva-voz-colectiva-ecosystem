<?php
// Ejecutar exclusivamente desde el directorio privado del dominio.
if (PHP_SAPI!=='cli') exit;
if (!is_file('voluntariado.sqlite') || !is_file('policy.sha256')) exit("Directorio incorrecto\n");
$email=trim(readline('Correo confirmado: '));
$db=new PDO('sqlite:voluntariado.sqlite');
$db->beginTransaction();
$q=$db->prepare("SELECT id FROM users WHERE email=? AND role='Voluntario' AND policy=? AND (SELECT count(*) FROM users)=1");
$q->execute([$email,trim(file_get_contents('policy.sha256'))]);
$id=$q->fetchColumn();
$q->closeCursor();
if (!$id || readline('Confirmar Superadministrador para '.$email.' (SI): ')!=='SI') exit("Cancelado\n");
$q=$db->prepare("UPDATE users SET role='Superadministrador',scope='' WHERE id=? AND email=? AND role='Voluntario'");
$q->execute([$id,$email]);
if ($q->rowCount()!==1) exit("Cancelado\n");
$db->prepare("INSERT INTO audit(actor,action,target) VALUES('Hostinger CLI','primer-superadministrador',?)")->execute([$id]);
$db->commit();
echo "Rol asignado. Cierra sesión y vuelve a ingresar.\n";
