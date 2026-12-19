import { z } from 'zod';
import { exigeMedioPago, totalDocumento } from '@/utils/bancarizacion';
import { clienteDocumentoSchema, detalleItemSchema, cuotaSchema, medioPagoSchema, detraccionSchema, percepcionSchema } from './common.schema';

export const invoiceSchema = z.object({
  company_id: z.number().min(1, 'Seleccione empresa'),
  branch_id: z.number().min(1, 'Seleccione sucursal'),
  serie: z.string().min(1, 'Requerido').max(4),
  fecha_emision: z.string().min(1, 'Fecha requerida'),
  fecha_vencimiento: z.string().optional().or(z.literal('')),
  moneda: z.enum(['PEN', 'USD']),
  tipo_operacion: z.string().max(4).optional(),
  forma_pago_tipo: z.enum(['Contado', 'Credito']),
  forma_pago_cuotas: z.array(cuotaSchema).optional(),
  client: clienteDocumentoSchema,
  detalles: z.array(detalleItemSchema).min(1, 'Debe agregar al menos un item'),
  detraccion: detraccionSchema.optional(),
  percepcion: percepcionSchema.optional(),
  medios_pago: z.array(medioPagoSchema).optional(),
  observaciones: z.string().max(1000).optional().or(z.literal('')),
  numero_orden_compra: z.string().max(50).optional().or(z.literal('')),
}).superRefine((data, ctx) => {
  // Credito requires cuotas
  if (data.forma_pago_tipo === 'Credito') {
    if (!data.forma_pago_cuotas || data.forma_pago_cuotas.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Debe agregar al menos una cuota para pago a credito',
        path: ['forma_pago_cuotas'],
      });
    }
  }

  const total = totalDocumento(data.detalles);
  if (exigeMedioPago(data.forma_pago_tipo, data.moneda, total)) {
    const pagado = (data.medios_pago ?? []).reduce((s, p) => s + p.monto, 0);
    if (pagado < total - 0.005) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: pagado ? `Los pagos suman ${pagado.toFixed(2)} y la factura es de ${total.toFixed(2)}` : 'Indique cómo pagó el cliente',
        path: ['medios_pago'],
      });
    }
  }

  // Fecha vencimiento >= fecha emision
  if (data.fecha_vencimiento && data.fecha_emision && data.fecha_vencimiento < data.fecha_emision) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'La fecha de vencimiento debe ser posterior a la de emision',
      path: ['fecha_vencimiento'],
    });
  }
});

export type InvoiceFormValues = z.infer<typeof invoiceSchema>;
