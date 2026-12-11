/**
 * La landing: la portada pública de Lalan, sin sesión.
 * Estilos y página propios (no usa React ni Tailwind: carga rápido y se
 * comparte bien), más la medición anónima, el piloto y el mapa de calor.
 */
import './pagina.js';
import { haySesion } from './api';
import { iniciarMedicion } from './medicion';
import { iniciarPiloto } from './piloto';
import { iniciarCalor } from './calor';
import { iniciarHuevo } from './huevo';
import { iniciarOtroNegocio } from './otroNegocio';
import { iniciarAsistente } from './asistente';
import { iniciarPlanes } from './planes';
import { iniciarHistoria } from './historiaPerezosa';
import { iniciarPortadaViva } from './portadaViva';
import { iniciarPunteros } from './punteros';
import { iniciarFabrica } from './fabrica';
import { guardarRefDeDireccion } from '../services/recomendacion';

// Quien ya tiene sesión en este aparato ve "Ir a mi salón" en vez de "Entrar"
if (haySesion()) {
  const entrar = document.getElementById('enlace-entrar');
  if (entrar) entrar.textContent = 'Ir a mi salón';
}

// Llegó por el enlace de un embajador (?ref=): se guarda para cuando cree su cuenta
guardarRefDeDireccion();
void iniciarMedicion();
void iniciarPiloto();
void iniciarCalor();
iniciarHuevo();
void iniciarOtroNegocio();
iniciarAsistente();
void iniciarPlanes();
iniciarHistoria();
iniciarPortadaViva();
iniciarPunteros();
iniciarFabrica();
