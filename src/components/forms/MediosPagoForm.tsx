import { useEffect, useRef } from 'react';
import { Alert, Button, Collapse, Input, InputNumber, Select } from 'antd';
import { PlusOutlined, DeleteOutlined } from '@ant-design/icons';
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import { useQuery } from '@tanstack/react-query';
import { bancarizacionService } from '@/services/bancarizacion.service';
import { MEDIO_PAGO_EFECTIVO, MEDIOS_PAGO_CON_BANCO, MEDIOS_PAGO_PANEL } from '@/utils/constants';
import { exigeMedioPago, totalDocumento } from '@/utils/bancarizacion';
import { formatMoney } from '@/utils/format';

interface Pago { tipo: string; monto: number; referencia?: string; entidad_financiera?: string }
type ErroresPago = Partial<Record<keyof Pago, { message?: string }>>;

/** `exigir`: al contado y sobre el umbral de la Ley 28194 hay que decir cómo pagó el cliente. */
export default function MediosPagoForm({ exigir = false }: { exigir?: boolean }) {
  const { control, setValue, trigger, formState: { errors, isSubmitted } } = useFormContext();
  const { fields, append, remove } = useFieldArray({ control, name: 'medios_pago' });
  const pagos: Pago[] = useWatch({ control, name: 'medios_pago' }) ?? [];
  const detalles = useWatch({ control, name: 'detalles' });
  const formaPago = useWatch({ control, name: 'forma_pago_tipo' });
  const moneda = useWatch({ control, name: 'moneda' });
  const { data: catalogo, isLoading, isError } = useQuery({
    queryKey: ['medios-pago'], queryFn: bancarizacionService.getMediosPago, staleTime: 30 * 60 * 1000,
  });

  const total = totalDocumento(detalles);
  const obligatorio = exigir && exigeMedioPago(formaPago, moneda, total);
  const montoPuesto = useRef<number | null>(null); // monto que llenó el formulario, no el vendedor
  const primero = pagos[0];

  useEffect(() => {
    if (obligatorio && pagos.length === 0) {
      montoPuesto.current = total;
      append({ tipo: '', monto: total, referencia: '', entidad_financiera: '' }, { shouldFocus: false });
    } else if (pagos.length === 1 && montoPuesto.current !== null) {
      if (!obligatorio && !primero.tipo) {
        montoPuesto.current = null;
        remove(0);
      } else if (primero.monto === montoPuesto.current && total !== montoPuesto.current) {
        montoPuesto.current = total;
        setValue('medios_pago.0.monto', total);
      }
    }
  }, [obligatorio, pagos.length, primero?.tipo, primero?.monto, total, append, remove, setValue]);

  const errorPagos = errors.medios_pago as unknown as (ErroresPago[] & { message?: string; root?: { message?: string } }) | undefined;
  const errorTotal = errorPagos?.root?.message ?? errorPagos?.message;
  const cambiar = (i: number, campo: keyof Pago, valor: string | number) => {
    setValue(`medios_pago.${i}.${campo}`, valor);
    if (isSubmitted) trigger('medios_pago'); // el banco y la operación dependen del tipo: se revisan juntos
  };
  const cambiarTipo = (i: number, tipo: string) => {
    if (tipo === MEDIO_PAGO_EFECTIVO) setValue(`medios_pago.${i}.referencia`, '');
    if (!MEDIOS_PAGO_CON_BANCO.includes(tipo)) setValue(`medios_pago.${i}.entidad_financiera`, '');
    cambiar(i, 'tipo', tipo);
  };
  const falta = Math.round((total - pagos.reduce((s, p) => s + (p.monto || 0), 0)) * 100) / 100;
  const saldo = falta > 0
    ? { texto: 'Falta completar', monto: falta, color: '#ad4e00' }
    : { texto: falta < 0 ? 'Se pasa del total por' : 'Pago completo', monto: falta < 0 ? -falta : total, color: falta < 0 ? '#ad4e00' : '#237804' };

  const lista = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {fields.map((fila, i) => {
        const pago = pagos[i];
        if (!pago) return null;
        const error = errorPagos?.[i];
        const mensaje = error?.tipo?.message ?? error?.monto?.message ?? error?.referencia?.message ?? error?.entidad_financiera?.message;
        return (
          <div key={fila.id} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 8 }}>
            <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8 }}>
              <Select
                aria-label="Medio de pago" showSearch optionFilterProp="label" placeholder="Elija cómo pagó" style={{ flex: 1, minWidth: 0 }}
                loading={isLoading} value={pago.tipo || undefined} onChange={(v) => cambiarTipo(i, v)}
                status={error?.tipo ? 'error' : undefined}
                options={MEDIOS_PAGO_PANEL.flatMap((c) => catalogo?.filter((m) => m.codigo === c).map((m) => ({ value: c, label: m.descripcion })) ?? [])}
              />
              {(!obligatorio || fields.length > 1) && (
                <Button type="text" danger aria-label="Quitar pago" icon={<DeleteOutlined />} onClick={() => remove(i)} />
              )}
            </div>
            <InputNumber
              aria-label="Monto pagado" prefix={moneda === 'USD' ? 'US$' : 'S/'} min={0.01} precision={2} style={{ width: '100%' }}
              value={pago.monto} onChange={(v) => cambiar(i, 'monto', v ?? 0)} status={error?.monto ? 'error' : undefined}
            />
            {pago.tipo && pago.tipo !== MEDIO_PAGO_EFECTIVO && (
              <Input
                aria-label="N° de operación" placeholder="N° de operación" maxLength={100} value={pago.referencia}
                onChange={(e) => cambiar(i, 'referencia', e.target.value)} status={error?.referencia ? 'error' : undefined}
              />
            )}
            {MEDIOS_PAGO_CON_BANCO.includes(pago.tipo) && (
              <Input
                aria-label="Banco" placeholder="Banco (BCP, BBVA…)" maxLength={100} value={pago.entidad_financiera}
                onChange={(e) => cambiar(i, 'entidad_financiera', e.target.value)} status={error?.entidad_financiera ? 'error' : undefined}
              />
            )}
            {mensaje && <div style={{ gridColumn: '1 / -1', fontSize: 12, color: '#cf1322' }}>{mensaje}</div>}
          </div>
        );
      })}
      {isError && <Alert type="error" showIcon message="No se pudo cargar la lista de medios de pago. Recargue la página." />}
      {errorTotal && <div style={{ fontSize: 12, color: '#cf1322' }}>{errorTotal}</div>}
      {total > 0 && fields.length > 0 && (
        <div aria-live="polite" style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontWeight: 500, color: saldo.color }}>
          <span>{saldo.texto}</span>
          <span style={{ whiteSpace: 'nowrap' }}>{formatMoney(saldo.monto, moneda)}</span>
        </div>
      )}
      {obligatorio && pagos.some((p) => p.tipo === MEDIO_PAGO_EFECTIVO) && (
        <Alert type="warning" showIcon message="Pago en efectivo: el cliente no podrá usar el gasto ni el IGV de lo que pague así (Ley 28194)." />
      )}
      <Button
        size="small" type="dashed" icon={<PlusOutlined />} style={{ alignSelf: 'flex-start' }}
        onClick={() => append({ tipo: '', monto: Math.max(falta, 0), referencia: '', entidad_financiera: '' }, { shouldFocus: false })}
      >
        {fields.length ? 'Agregar otro pago' : 'Agregar pago'}
      </Button>
    </div>
  );

  if (obligatorio) {
    return (
      <div style={{ border: '1px solid #b9d2f5', background: '#f5f9ff', borderRadius: 8, padding: 12 }}>
        <div style={{ fontWeight: 500, color: '#1f3a5f' }}>¿Cómo pagó el cliente?</div>
        <div style={{ fontSize: 12, color: '#5b6573', marginBottom: 10 }}>
          La factura es de {formatMoney(total, moneda)} al contado. Si todavía no paga, emítala al crédito.
        </div>
        {lista}
      </div>
    );
  }
  return <Collapse size="small" items={[{ key: 'medios_pago', label: 'Medios de pago (opcional)', children: lista }]} />;
}
