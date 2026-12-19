// Mismo esquema de seguridad que services/_security.js en api-unificada (CORS por
// lista blanca, headers de seguridad, trust proxy + rate limit por IP, JWT).
// Servicio aparte, repo aparte → se duplica el módulo en vez de compartirlo entre
// repos. El JWT_SECRET debe ser EXACTAMENTE el mismo que en api-unificada: el
// token lo emite el login de allá, este servicio solo lo valida.
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error('Falta JWT_SECRET en las variables de entorno — es obligatorio para validar sesiones.');
}

// Si ALLOWED_ORIGINS no está configurada, se permite cualquier origen (nunca
// bloquear al propio frontend por una variable sin setear — ver el incidente
// documentado en api-unificada).
const origenesPermitidos = (process.env.ALLOWED_ORIGINS || '')
  .split(',').map(s => s.trim()).filter(Boolean);

const corsOptions = {
  origin(origin, cb) {
    if (!origenesPermitidos.length) return cb(null, true);
    if (!origin || origenesPermitidos.includes(origin)) return cb(null, true);
    cb(null, false);
  },
};

const limiteGeneral = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Demasiadas solicitudes. Intenta de nuevo en unos minutos.' },
});

function aplicarSeguridad(app) {
  app.set('trust proxy', 1);
  app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }));
  app.use(cors(corsOptions));
  app.use(limiteGeneral);
}

/** Exige el JWT (emitido por el login de api-unificada) en todas las rutas. */
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : null;
  if (!token) return res.status(401).json({ success: false, message: 'No autenticado.' });
  try {
    req.usuario = jwt.verify(token, JWT_SECRET);
    next();
  } catch (e) {
    res.status(401).json({ success: false, message: 'Sesión inválida o expirada. Vuelve a iniciar sesión.' });
  }
}

module.exports = { aplicarSeguridad, requireAuth };
