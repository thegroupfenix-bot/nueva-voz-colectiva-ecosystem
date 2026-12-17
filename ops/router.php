<?php
if (PHP_SAPI!=='cli-server' || !getenv('NVC_TEST_AUTH')) {http_response_code(404);exit;}
header('Cache-Control: private, no-store');
header('X-Robots-Tag: noindex, nofollow');
if (!in_array($_SERVER['HTTP_HOST']??'',['localhost:18764','127.0.0.1:18764'],true)) {
    http_response_code(403);exit;
}
if (($_SERVER['PHP_AUTH_USER']??'')!=='ensayo' || !hash_equals(getenv('NVC_TEST_AUTH'),$_SERVER['PHP_AUTH_PW']??'')) {
    header('WWW-Authenticate: Basic realm="Ensayo privado"');
    http_response_code(401);exit;
}
$path=parse_url($_SERVER['REQUEST_URI'],PHP_URL_PATH);
if (in_array($path,['/participa.html','/contacto.html'],true)) {
    $html=file_get_contents($_SERVER['DOCUMENT_ROOT'].$path);
    echo str_replace(['<form hidden ','display:none;','id="canal-publico"','<body '],
        ['<form ','','hidden id="canal-publico"','<body data-ensayo="1" '],$html);
    exit;
}
if ($path==='/sw.js') {http_response_code(404);exit;}
return false;
