# Publicar surtidom

Orden: Supabase, Vercel, revisión y tus datos. Corre los comandos en PowerShell, dentro de `surtidom-app`. Los pasos con cuentas, claves y pagos los haces tú.

## 1. Supabase en la nube

1. Crea un proyecto en https://supabase.com/dashboard. Elige la región **East US (North Virginia)**, la misma de `vercel.json`. Guarda la contraseña de la base.
2. Conecta esta carpeta:

```powershell
npx supabase login
```
```powershell
npx supabase link
```

3. Mira qué se va a aplicar y luego aplícalo. No carga ejemplos ni copia datos de tu PC:

```powershell
npx supabase db push --remote --dry-run
```
```powershell
npx supabase db push --remote
```

4. En **Authentication**:
   - **URL Configuration:** Site URL con la dirección real de la tienda y Redirect URLs con esa dirección terminada en `/**`.
   - **Sign In / Providers, Email:** contraseña mínima de 8 y "Confirm email" activado, después de configurar el SMTP y las plantillas. Sin SMTP nadie podría terminar de registrarse.
   - **Emails, SMTP Settings:** tu servicio de correo. Sin SMTP, Supabase solo escribe a miembros de tu equipo (2 mensajes por hora) y tus clientes no podrán recuperar su contraseña.
   - **Emails, Templates, Reset Password:** asunto "Cambia tu contraseña de surtidom" y el contenido de `supabase/templates/recuperar.html`.
   - **Emails, Templates, Confirm sign up:** asunto "Confirma tu correo en surtidom" y el contenido de `supabase/templates/confirmar.html`.
   - **Rate Limits:** los accesos pasan por el servidor de la tienda y comparten IP. Si muchos clientes entran a la vez, sube el límite de inicio de sesión.
5. En **Integrations, Cron**, confirma que `surtidom-vencer-transferencias` está activa. Cancela las transferencias vencidas.

**Plan:** al 24 de diciembre de 2026, el gratuito pausa el proyecto tras una semana sin uso, no incluye copias de seguridad y limita la base a 500 MB. El Pro, desde US$25 al mes, guarda copias diarias por 7 días. Para vender, usa el Pro. Fuente: https://supabase.com/pricing

## 2. Claves

Crea el archivo y complétalo:

```powershell
Copy-Item .env.example .env.produccion
```

- Las tres de Supabase están en Project Settings, API Keys.
- `NEXT_PUBLIC_SITE_URL` es la dirección final con `https://`, sin barra al final.
- `RATE_LIMIT_SALT` es un texto nuevo. No uses el de tu PC ni lo cambies después:

```powershell
node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
```

Git y Vercel ignoran `.env.produccion`. No lo envíes por correo ni WhatsApp.

## 3. Vercel

```powershell
npx vercel login
```
```powershell
npx vercel link
```

En el proyecto, abre Settings, Environment Variables, e importa `.env.produccion` para **Production**. Marca `SUPABASE_SECRET_KEY` y `RATE_LIMIT_SALT` como sensibles. Agrega tu dominio en Settings, Domains. Después publica:

```powershell
npx vercel --prod
```

Si cambias una variable, vuelve a publicar: la versión anterior conserva los valores viejos. Confirma en los términos de Vercel qué plan te corresponde para una tienda.

## 4. Tu administrador

Regístrate en la tienda publicada y corre, con tu correo:

```powershell
node --env-file=.env.produccion scripts/crear-admin.mjs correo@ejemplo.com
```

## 5. Revisa

Dice qué falta. Solo consulta; no cambia nada:

```powershell
npm run publicar:revisar
```

Mide la velocidad en un celular con 4G lento. Los productos de esta medición son los de ejemplo; si ya no existen, cambia la ruta en `scripts/medir.mjs`:

```powershell
npm run medir -- https://tu-tienda.com
```

## 6. Antes de anunciarla

- Configuración: WhatsApp, cuentas bancarias y pedido mínimo al por mayor reales.
- Zonas, productos, costos y existencia reales.
- Textos de ayuda, términos y privacidad revisados por ti, mejor con un abogado.
- Pregunta a tu contador si el envío lleva ITBIS y cómo emitir los e-CF en Alanube.
- Haz un pedido de prueba con cada método de pago, entrégalo y cancela otro.
- Pide recuperar tu contraseña y confirma que llega el correo.
- Instala la app en un Android y en un iPhone.

## Actualizar después

Con cambios en la base, aplícalos **antes** de publicar:

```powershell
npx supabase db push --remote
```
```powershell
npx vercel --prod
```

Si una versión sale mal, en Vercel abre Deployments, elige la anterior y promuévela. Eso no revierte la base.
