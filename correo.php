<?php
use PHPMailer\PHPMailer\PHPMailer;
if (!isset($dir)) {http_response_code(404); exit;}
const DOMAIN='corporacionnuevavozcolectiva.org';
const SUBJECTS=[
 'codigo'=>'Acceso o recuperación de cuenta', 'alta'=>'Bienvenida y confirmación de registro',
 'contacto'=>'Consulta institucional', 'inscribir'=>'Confirmación de actividad',
 'reto'=>'Reto territorial', 'encuesta'=>'Consulta comunitaria', 'encuentro'=>'Encuentro comunitario',
 'medalla'=>'Reconocimiento', 'certificar'=>'Certificado disponible', 'admin'=>'Aviso administrativo'
];
function sendMessage(string $to,string $body,string $kind='admin',string $program='nvc'): bool {
    global $secretPath,$db;
    $recipient=hash('sha256',strtolower($to));
    if (queryDb("SELECT 1 FROM deliveries WHERE recipient=? AND status='rebote' LIMIT 1",[$recipient])->fetchColumn()) return false;
    if (queryDb("SELECT count(*) FROM deliveries WHERE recipient=? AND created>datetime('now','-1 hour')",[$recipient])->fetchColumn()>=30) return false;
    $ref=bin2hex(random_bytes(12));
    queryDb('INSERT INTO deliveries(ref,recipient,kind,status) VALUES(?,?,?,?)',[$ref,$recipient,$kind,'pendiente']);
    try {
        $mail=new PHPMailer(true);
        $mail->isSMTP();
        $mail->Timeout=10;
        $mail->CharSet='UTF-8';
        $mail->Host='smtp.hostinger.com';
        $mail->Port=465;
        $mail->SMTPAuth=true;
        $mail->SMTPSecure=PHPMailer::ENCRYPTION_SMTPS;
        $mail->Username='noreply@'.DOMAIN;
        $mail->Password=trim(file_get_contents($secretPath));
        $mail->setFrom($mail->Username,'Nueva Voz Colectiva');
        $reply=$program==='42'?'somos42':(in_array($kind,['codigo','contacto'],true)?'info':'voluntarios');
        $mail->addReplyTo($reply.'@'.DOMAIN);
        $mail->addAddress($to);
        $mail->Subject=SUBJECTS[$kind].' · Nueva Voz Colectiva';
        $mail->MessageID='<'.$ref.'@'.DOMAIN.'>';
        $mail->Body="Corporación Nueva Voz Colectiva\n\n".$body."\n\nhttps://".DOMAIN."/participa.html\nNo compartas claves ni códigos.";
        $mail->send();
        $status='aceptado';
    } catch (Throwable $e) {
        $status='error';
    }
    queryDb('UPDATE deliveries SET status=? WHERE ref=?',[$status,$ref]);
    return $status==='aceptado';
}
