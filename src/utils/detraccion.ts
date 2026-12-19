import type { DetalleItem } from '@/types/common.types';
import { calculateItemTotals } from './tax-calculator';

export const MINIMO_DETRACCION = 700;

/** Suma con IGV de las líneas de servicio (ZZ): la detracción no toca los productos de la misma factura. */
export function totalServicios(detalles: Partial<DetalleItem>[] = []): number {
  const total = detalles.filter((d) => d.unidad === 'ZZ').reduce((s, d) => s + calculateItemTotals(d).total_item, 0);
  return Math.round(total * 100) / 100;
}

/** Monto a detraer con el código de la empresa. Con otro código elegido a mano lo calcula la API sobre el total. */
export function montoDetraccionServicios(
  v: { detalles: unknown[]; detraccion?: { codigo_bien_servicio?: string; porcentaje?: number } },
  codigoEmpresa?: string | null,
): number | undefined {
  const base = totalServicios(v.detalles as Partial<DetalleItem>[]);
  if (!base || !v.detraccion?.porcentaje || v.detraccion.codigo_bien_servicio !== codigoEmpresa) return undefined;
  return Math.round(base * v.detraccion.porcentaje) / 100;
}
