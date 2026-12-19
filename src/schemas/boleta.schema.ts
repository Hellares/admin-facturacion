import { z } from 'zod';
import { clienteDocumentoSchema, detalleItemSchema, cuotaSchema, medioPagoSchema, detraccionSchema } from './common.schema';
import { calculateDocumentTotals } from '@/utils/tax-calculator';

/** Cliente de la boleta simple (tipo 0 = sin documento, catalogo 06 de SUNAT). */
export const CLIENTE_VARIOS = { tipo_documento: '0', numero_documento: '00000000', razon_social: 'CLIENTE VARIOS' } as const;

/** Desde este total (S/) SUNAT exige identificar al cliente de la boleta. */
const TOPE_SIN_DOCUMENTO = 700;

/** Ni documento ni nombre: la boleta sale a CLIENTE VARIOS. */
export function esClienteVacio(client?: { numero_documento?: string; razon_social?: string }): boolean {
  return !client?.numero_documento?.trim() && !client?.razon_social?.trim();
}

export const boletaSchema = z.object({
  company_id: z.number().min(1, 'Seleccione empresa'),
  branch_id: z.number().min(1, 'Seleccione sucursal'),
  serie: z.string().min(1, 'Requerido').max(4),
  fecha_emision: z.string().min(1, 'Fecha requerida'),
  fecha_vencimiento: z.string().optional().or(z.literal('')),
  moneda: z.enum(['PEN', 'USD']),
  tipo_operacion: z.string().max(4).optional(),
  metodo_envio: z.enum(['individual', 'resumen_diario']),
  forma_pago_tipo: z.enum(['Contado', 'Credito']),
  forma_pago_cuotas: z.array(cuotaSchema).optional(),
  client: clienteDocumentoSchema,
  detalles: z.array(detalleItemSchema).min(1, 'Debe agregar al menos un item'),
  detraccion: detraccionSchema.optional(),
  medios_pago: z.array(medioPagoSchema).optional(),
  observaciones: z.string().max(1000).optional().or(z.literal('')),
}).superRefine((data, ctx) => {
  if (/^0+$/.test(data.client.numero_documento)) {
    if (data.moneda === 'PEN' && calculateDocumentTotals(data.detalles).mto_imp_venta > TOPE_SIN_DOCUMENTO) {
      ctx.addIssue({
        code: 'custom',
        message: `Una boleta de mas de S/ ${TOPE_SIN_DOCUMENTO} necesita el documento y el nombre del cliente`,
        path: ['client', 'numero_documento'],
      });
    }
    // CLIENTE VARIOS es un registro compartido: no puede guardar el correo de una persona
    if (data.client.email) {
      ctx.addIssue({
        code: 'custom',
        message: 'Para usar un correo identifique al cliente, o envie la boleta desde la lista',
        path: ['client', 'email'],
      });
    }
  }
  if (data.forma_pago_tipo === 'Credito') {
    if (!data.forma_pago_cuotas || data.forma_pago_cuotas.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Debe agregar al menos una cuota para pago a credito',
        path: ['forma_pago_cuotas'],
      });
    }
  }
});

export type BoletaFormValues = z.infer<typeof boletaSchema>;
