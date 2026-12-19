import { useEffect, useRef, useState } from 'react';
import { Alert, Button } from 'antd';
import { useFormContext, useWatch } from 'react-hook-form';
import { useCompanyContextStore } from '@/stores/company-context.store';
import { formatMoney } from '@/utils/format';
import { MINIMO_DETRACCION, montoDetraccionServicios, totalServicios } from '@/utils/detraccion';

/** Aplica la detracción configurada en la empresa a las facturas de servicios, o avisa si falta configurarla. */
export default function DetraccionServicios() {
  const { control, setValue } = useFormContext();
  const detalles = useWatch({ control, name: 'detalles' });
  const moneda = useWatch({ control, name: 'moneda' });
  const detraccion = useWatch({ control, name: 'detraccion' });
  const empresa = useCompanyContextStore((s) => s.companies.find((c) => c.id === s.selectedCompanyId));
  const [quitada, setQuitada] = useState(false);
  const puesta = useRef(false);

  const codigoEmpresa = empresa?.codigo_detraccion;
  const cuentaEmpresa = empresa?.cuenta_detraccion;
  const codigo = detraccion?.codigo_bien_servicio;
  const base = totalServicios(detalles);
  // shortcut: el mínimo es en soles; en dólares haría falta el tipo de cambio, la detracción va a mano.
  const corresponde = moneda === 'PEN' && base > MINIMO_DETRACCION;
  const aplicar = corresponde && !!codigoEmpresa && !quitada;

  useEffect(() => {
    const poner = (cod?: string, cuenta?: string) => {
      setValue('detraccion.codigo_bien_servicio', cod);
      setValue('detraccion.cuenta_banco', cuenta);
      if (!cod) setValue('detraccion', undefined);
    };
    if (aplicar && !codigo && !puesta.current) {
      puesta.current = true;
      poner(codigoEmpresa!, cuentaEmpresa ?? '');
    } else if (!aplicar && puesta.current) {
      puesta.current = false;
      if (codigo === codigoEmpresa) poner();
    }
  }, [aplicar, codigo, codigoEmpresa, cuentaEmpresa, setValue]);

  if (codigo && codigo === codigoEmpresa) {
    const monto = montoDetraccionServicios({ detalles: detalles ?? [], detraccion }, codigoEmpresa);
    return (
      <Alert
        type="info" showIcon style={{ marginTop: 12 }}
        message={`Detracción ${codigo} (${detraccion.porcentaje ?? '…'}%)${monto ? `: ${formatMoney(monto, 'PEN')}` : ''}`}
        description={`Cuenta del Banco de la Nación: ${detraccion.cuenta_banco}`}
        action={<Button size="small" onClick={() => setQuitada(true)}>Quitar</Button>}
      />
    );
  }
  if (!corresponde || codigo) return null;
  return (
    <Alert
      type="warning" showIcon style={{ marginTop: 12 }}
      message="Este servicio podría llevar detracción"
      description={codigoEmpresa
        ? 'Se quitó de esta factura.'
        : 'Supera S/ 700 y la empresa no tiene configurada su detracción. Consúltelo con su contador.'}
      action={codigoEmpresa ? <Button size="small" onClick={() => setQuitada(false)}>Agregar</Button> : undefined}
    />
  );
}
