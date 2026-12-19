// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFormContext } from 'react-hook-form';
import InvoiceFormPage from './InvoiceFormPage';
import { invoiceService } from '@/services/invoice.service';
import { useCompanyContextStore } from '@/stores/company-context.store';

vi.mock('@/services/invoice.service', () => ({
  invoiceService: { create: vi.fn().mockResolvedValue({ id: 1, numero_completo: 'F001-1' }) },
}));
vi.mock('@/services/catalog.service', () => ({
  catalogService: { getDetracciones: vi.fn().mockResolvedValue([{ codigo: '020', descripcion: 'Mantenimiento', porcentaje: 12 }]) },
}));
vi.mock('@/services/bancarizacion.service', () => ({
  bancarizacionService: { getMediosPago: vi.fn().mockResolvedValue([{ codigo: 'TRAN', descripcion: 'Transferencia bancaria' }, { codigo: 'EFEC', descripcion: 'Efectivo' }, { codigo: 'CHEQ', descripcion: 'Cheque no negociable' }]) },
}));
const linea = (unidad: string, precio: number) => ({
  codigo: '', descripcion: 'X', unidad, cantidad: 1, mto_precio_unitario: precio, tip_afe_igv: '10', porcentaje_igv: 18,
});
let lineas = [linea('ZZ', 1000)];
vi.mock('@/components/forms/ItemsTable', () => ({
  default: function Items() {
    const { setValue } = useFormContext();
    return (
      <button type="button" onClick={() => {
        setValue('detalles', lineas);
        setValue('client', { tipo_documento: '6', numero_documento: '20132373958', razon_social: 'CLIENTE SAC', direccion: 'AV 1' });
      }}>cargar</button>
    );
  },
}));

window.matchMedia ??= ((q: string) => ({
  matches: false, media: q, onchange: null,
  addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
})) as unknown as typeof window.matchMedia;
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function abrir(items: typeof lineas, configurada = true) {
  lineas = items;
  useCompanyContextStore.setState({
    selectedCompanyId: 1, selectedBranchId: 1, branches: [{ id: 1, series_factura: ['F001'] }],
    companies: [{ id: 1, codigo_detraccion: configurada ? '020' : null, cuenta_detraccion: configurada ? '00-741-123456' : null }],
  } as never);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter><InvoiceFormPage /></MemoryRouter>
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByText('cargar'));
}
async function emitir() {
  fireEvent.click(screen.getByRole('button', { name: /Emitir factura/ }));
  await waitFor(() => expect(invoiceService.create).toHaveBeenCalledTimes(1));
  return vi.mocked(invoiceService.create).mock.calls[0][0].detraccion;
}

describe('InvoiceFormPage: detracción por servicios', () => {
  it('servicio de más de S/ 700: sale con el código, la cuenta y el monto, solo sobre el servicio', async () => {
    abrir([linea('ZZ', 1000), linea('NIU', 500)]);
    await screen.findByText(/Detracción 020 \(12%\): S\/ 120\.00/);
    expect(await emitir()).toMatchObject({ codigo_bien_servicio: '020', cuenta_banco: '00-741-123456', porcentaje: 12, monto: 120 });
  }, 20000);

  it('al quitarla se emite sin detracción', async () => {
    abrir([linea('ZZ', 1000)]);
    await screen.findByText(/S\/ 120\.00/);
    fireEvent.click(screen.getByRole('button', { name: 'Quitar' }));
    await screen.findByText('Se quitó de esta factura.');
    expect(await emitir()).toBeUndefined();
  }, 20000);

  it('hasta S/ 700 o con productos no aplica', async () => {
    abrir([linea('ZZ', 700), linea('NIU', 1300)]); // S/ 2,000 justos: tampoco pide cómo pagó
    expect(await emitir()).toBeUndefined();
  }, 20000);

  it('sin configurar la empresa solo avisa', async () => {
    abrir([linea('ZZ', 1000)], false);
    await screen.findByText('Este servicio podría llevar detracción');
    expect(await emitir()).toBeUndefined();
  }, 20000);
});

describe('InvoiceFormPage: cómo pagó el cliente', () => {
  const elegir = async (opcion: string) => {
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Medio de pago' }));
    fireEvent.click(await screen.findByTitle(opcion));
  };
  const intentar = () => fireEvent.click(screen.getByRole('button', { name: /Emitir factura/ }));
  const enviado = async () => {
    await waitFor(() => expect(invoiceService.create).toHaveBeenCalledTimes(1));
    return vi.mocked(invoiceService.create).mock.calls[0][0].medios_pago;
  };

  it('sobre S/ 2,000 no emite sin el pago; con transferencia pide operación y banco', async () => {
    abrir([linea('NIU', 2680)]);
    await screen.findByText('¿Cómo pagó el cliente?');
    intentar();
    await screen.findByText('Elija cómo pagó', { selector: 'div' });
    await elegir('Transferencia bancaria');
    await screen.findByText('Ponga el N° de operación');
    fireEvent.change(screen.getByLabelText('N° de operación'), { target: { value: '998877' } });
    await screen.findByText('Ponga el banco');
    expect(invoiceService.create).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Banco'), { target: { value: 'BCP' } });
    intentar();
    expect(await enviado()).toEqual([{ tipo: 'TRAN', monto: 2680, referencia: '998877', entidad_financiera: 'BCP' }]);
  }, 30000);

  it('en efectivo avisa y deja emitir; si el pago no cubre el total, no', async () => {
    abrir([linea('NIU', 2500)]);
    await screen.findByText('¿Cómo pagó el cliente?');
    await elegir('Efectivo');
    expect(screen.queryByTitle('Cheque no negociable')).toBeNull();
    await screen.findByText(/no podrá usar el gasto ni el IGV/);
    const monto = screen.getByLabelText('Monto pagado');
    expect(screen.getByText('Pago completo')).toBeTruthy();
    fireEvent.change(monto, { target: { value: '2000' } });
    expect((await screen.findByText('Falta completar')).parentElement?.textContent).toContain('S/ 500.00');
    intentar();
    await screen.findByText('Los pagos suman 2000.00 y la factura es de 2500.00');
    expect(invoiceService.create).not.toHaveBeenCalled();
    fireEvent.change(monto, { target: { value: '2600' } });
    expect((await screen.findByText('Se pasa del total por')).parentElement?.textContent).toContain('S/ 100.00');
    fireEvent.change(monto, { target: { value: '2000' } });
    fireEvent.click(screen.getByRole('button', { name: /Agregar otro pago/ })); // entra con lo que falta
    await waitFor(() => expect(screen.getAllByLabelText('Monto pagado')).toHaveLength(2));
    expect((screen.getAllByLabelText('Monto pagado')[1] as HTMLInputElement).value).toBe('500.00');
    expect(screen.getByText('Pago completo')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Quitar pago' })[1]);
    await screen.findByText('Falta completar');
    fireEvent.change(monto, { target: { value: '2500' } });
    intentar();
    expect(await enviado()).toMatchObject([{ tipo: 'EFEC', monto: 2500 }]);
  }, 30000);

  it('si el total baja del umbral, el cuadro se va y no estorba', async () => {
    abrir([linea('NIU', 2500)]);
    await screen.findByText('¿Cómo pagó el cliente?');
    lineas = [linea('NIU', 900)];
    fireEvent.click(screen.getByText('cargar'));
    await waitFor(() => expect(screen.queryByText('¿Cómo pagó el cliente?')).toBeNull());
    intentar();
    expect(await enviado()).toBeUndefined();
  }, 30000);
});
