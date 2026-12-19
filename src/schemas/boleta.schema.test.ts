import { describe, it, expect } from 'vitest';
import { boletaSchema, CLIENTE_VARIOS, esClienteVacio } from './boleta.schema';

const boleta = (client: object, precio = 50, moneda = 'PEN') => ({
  company_id: 1, branch_id: 1, serie: 'B001', fecha_emision: '2026-12-19', moneda,
  metodo_envio: 'individual', forma_pago_tipo: 'Contado', client,
  detalles: [{ codigo: 'P1', descripcion: 'Producto', unidad: 'NIU', cantidad: 1, mto_precio_unitario: precio, tip_afe_igv: '10', porcentaje_igv: 18 }],
});
const errores = (b: object) => {
  const r = boletaSchema.safeParse(b);
  return r.success ? [] : r.error.issues.map((i) => i.path.join('.'));
};

it('el codigo del producto es opcional', () => {
  const b = boleta(CLIENTE_VARIOS);
  b.detalles[0].codigo = '';
  expect(errores(b)).toEqual([]);
});

describe('boleta a CLIENTE VARIOS', () => {
  it('solo aplica si faltan el documento Y el nombre', () => {
    expect(esClienteVacio({ numero_documento: ' ', razon_social: '' })).toBe(true);
    expect(esClienteVacio({ numero_documento: '', razon_social: 'ANA' })).toBe(false);
    expect(esClienteVacio({ numero_documento: '40476231', razon_social: '' })).toBe(false);
  });

  it('es valida hasta S/ 700 y pide identificar al cliente por encima', () => {
    expect(errores(boleta(CLIENTE_VARIOS, 700))).toEqual([]);
    expect(errores(boleta(CLIENTE_VARIOS, 700.01))).toEqual(['client.numero_documento']);
    expect(errores(boleta({ tipo_documento: '1', numero_documento: '40476231', razon_social: 'ANA' }, 900))).toEqual([]);
  });

  it('no acepta un correo: el registro es compartido', () => {
    expect(errores(boleta({ ...CLIENTE_VARIOS, email: 'ana@correo.com' }))).toEqual(['client.email']);
  });
});
