import type { DetalleItem } from '@/types/common.types';
import { BANCARIZACION_UMBRAL_PEN, BANCARIZACION_UMBRAL_USD } from './constants';
import { calculateDocumentTotals } from './tax-calculator';

export function totalDocumento(detalles: unknown[] = []): number {
  return Math.round(calculateDocumentTotals(detalles as Partial<DetalleItem>[]).mto_imp_venta * 100) / 100;
}

/** Ley 28194: al contado y sobre el umbral hay que indicar cómo pagó el cliente. */
export function exigeMedioPago(formaPago: string | undefined, moneda: string | undefined, total: number): boolean {
  return formaPago === 'Contado' && total > (moneda === 'USD' ? BANCARIZACION_UMBRAL_USD : BANCARIZACION_UMBRAL_PEN);
}
