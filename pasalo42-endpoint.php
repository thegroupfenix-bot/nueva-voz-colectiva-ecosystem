<?php
// Se incluye desde solicitudes.php, tras abrir la base privada y aplicar el control de frecuencia.
if (!isset($db,$action,$version)) { http_response_code(404); exit; }
if ($action==='pasaloEstado') {
    $rows=queryDb("SELECT town,COUNT(*) n FROM pasalo42 WHERE status='confirmada' GROUP BY town")->fetchAll(PDO::FETCH_ASSOC);
    $counts=[];$total=0;
    foreach ($rows as $row) {$counts[$row['town']]=(int)$row['n'];$total+=(int)$row['n'];}
    respond(['total'=>$total,'counts'=>$counts]);
}
if ($action==='pasaloRegistrar') {
    if (field('version')!==$version || field('consentimiento')!=='si' || field('adulto')!=='si') fail('Acepta la política vigente y confirma que eres mayor de edad.',409);
    $role=choice('role',['ayudar','necesito','pase']);
    $town=field('town',5);
    $catalog=json_decode(file_get_contents(__DIR__.'/divipola.json'),true,512,JSON_THROW_ON_ERROR);
    if (!isset($catalog['76']['municipios'][$town])) fail('Selecciona un territorio válido.');
    $kind=choice('kind',['Tiempo','Conocimiento','Mentoría','Alimentos','Artículos necesarios','Oportunidad laboral','Orientación','Acompañamiento','Otro gesto']);
    $name=field('nombre',120);$email=strtolower(field('correo',254));
    if (!filter_var($email,FILTER_VALIDATE_EMAIL)) fail('Revisa el correo.');
    $detail=field('detalle',1000);
    if (preg_match('~https?://|www\.|@|(?:\+?\d[\s.-]*){8,}~iu',$detail)) fail('No incluyas enlaces, teléfonos, correos ni documentos en la descripción.');
    $parent=strtoupper(field('parent_code',14,true));
    if ($parent!=='' && ($role!=='pase' || !preg_match('/^P42-[A-F0-9]{10}$/D',$parent)
        || !queryDb("SELECT 1 FROM pasalo42 WHERE code=? AND status='confirmada'",[$parent])->fetchColumn())) fail('El código anterior no corresponde a una acción confirmada.');
    limitRequests('pasalo-mail:'.$email,3);
    $file=$_FILES['imagen']??null;
    $hasImage=is_array($file) && (int)($file['error']??UPLOAD_ERR_NO_FILE)!==UPLOAD_ERR_NO_FILE;
    $image=null;
    if ($hasImage) {
        if (field('imagen_permiso',2,true)!=='si') fail('Confirma el permiso para compartir la imagen.');
        if (($file['error']??-1)!==UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name']??'')
            || ($file['size']??0)<1 || $file['size']>5*1024*1024) fail('La imagen debe ser JPG, PNG o WebP y pesar hasta 5 MB.');
        $info=@getimagesize($file['tmp_name']);
        if (!$info || $info[0]<1 || $info[1]<1 || $info[0]*$info[1]>16000000
            || !in_array($info['mime'],['image/jpeg','image/png','image/webp'],true)) fail('Formato o tamaño de imagen no válido.');
        if (!extension_loaded('gd')) fail('La carga de imágenes no está disponible en este momento.',503);
        $image=match($info['mime']) {
            'image/jpeg'=>@imagecreatefromjpeg($file['tmp_name']),
            'image/png'=>@imagecreatefrompng($file['tmp_name']),
            'image/webp'=>function_exists('imagecreatefromwebp') ? @imagecreatefromwebp($file['tmp_name']) : false
        };
        if (!$image) fail('No se pudo leer la imagen.');
    }
    $ref=bin2hex(random_bytes(10));
    if ($hasImage) {
        $photoDir=$dir.'/pasalo42-fotos';
        if ((!is_dir($photoDir) && !@mkdir($photoDir,0700)) || is_link($photoDir)
            || realpath($photoDir)!==realpath($dir).'/pasalo42-fotos') fail('No se pudo guardar la imagen.',503);
        $filename=$ref.'.jpg';
        $destination=$photoDir.'/'.$filename;
        if (!imagejpeg($image,$destination,85)) fail('No se pudo guardar la imagen.',503);
        chmod($destination,0600);
        imagedestroy($image);
    }
    queryDb('INSERT INTO decisions(subject,purpose,accepted,policy) VALUES(?,?,1,?)',[hash('sha256',$email),'pasalo42:'.$role,$version]);
    queryDb('INSERT INTO pasalo42(ref,role,town,kind,name,email,detail,parent_code,status,policy) VALUES(?,?,?,?,?,?,?,?,?,?)',[$ref,$role,$town,$kind,$name,$email,$detail,$parent,'pendiente',$version]);
    if ($hasImage) queryDb('INSERT INTO pasalo42_photos(ref,private_file,mime) VALUES(?,?,?)',[$ref,$filename,'image/jpeg']);
    $to=getenv('NVC_TO') ?: 'info@corporacionnuevavozcolectiva.org';
    $message="PÁSALO 42 · Caso pendiente $ref\nTipo: $role · Territorio: ".$catalog['76']['municipios'][$town]." · Apoyo: $kind\nNombre: $name · Correo: $email\nDescripción: $detail\nCódigo anterior: $parent\nImagen para revisión privada: ".($hasImage?"Sí":"No")."\nRevisar y coordinar de forma privada. No divulgar datos.";
    $sent=sendMessage($to,$message,'admin','42');
    queryDb('UPDATE pasalo42 SET notified=? WHERE ref=?',[(int)$sent,$ref]);
    respond(['received'=>$ref],201);
}
