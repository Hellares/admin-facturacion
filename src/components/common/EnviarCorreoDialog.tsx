import { useState } from 'react';
import { Modal, Input, Radio, Alert, Button, Tooltip, message } from 'antd';
import { MailOutlined, PlusOutlined } from '@ant-design/icons';
import apiClient from '@/lib/axios';
import { showApiError } from '@/lib/api-error';

export interface EnviarCorreoTarget {
  id: number;
  numero: string;
  clienteNombre?: string;
  /** Correo ya registrado del cliente, si tiene. */
  email?: string | null;
}

interface EmailCellProps {
  email?: string | null;
  enviarEmail?: boolean;
  /** Solo un comprobante aceptado por SUNAT se puede enviar. */
  aceptado: boolean;
  onClick: () => void;
}

/** Celda de la columna Email de las listas de facturas y boletas. */
export function EmailCell({ email, enviarEmail, aceptado, onClick }: EmailCellProps) {
  if (!aceptado) {
    return (
      <Tooltip title="Se podra enviar cuando SUNAT lo acepte">
        <span style={{ fontSize: 12, color: '#595959' }}>{email || 'Sin correo'}</span>
      </Tooltip>
    );
  }
  if (!email) {
    return (
      <Button size="small" type="dashed" icon={<PlusOutlined />} onClick={onClick}>
        Agregar correo
      </Button>
    );
  }
  return (
    <div style={{ minWidth: 0 }}>
      <Button
        size="small"
        type="link"
        icon={<MailOutlined />}
        onClick={onClick}
        title={`Enviar a ${email}`}
        style={{ padding: 0, maxWidth: '100%', fontSize: 12 }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{email}</span>
      </Button>
      <div style={{ fontSize: 11, color: enviarEmail ? '#3f6600' : '#595959' }}>
        {enviarEmail ? 'Envio automatico' : 'Solo envio manual'}
      </div>
    </div>
  );
}

interface EnviarCorreoDialogProps {
  documentType: 'invoices' | 'boletas';
  target: EnviarCorreoTarget;
  onClose: () => void;
  /** Se llama cuando el correo salio (para releer la lista). */
  onSent: () => void;
}

type Modo = 'siempre' | 'una_vez';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Ventana para enviar un comprobante por correo. Montarla solo cuando hay
 * target y con key={target.id}: su estado inicial sale de las props.
 */
export default function EnviarCorreoDialog({ documentType, target, onClose, onSent }: EnviarCorreoDialogProps) {
  const registrado = target.email || '';
  const [email, setEmail] = useState(registrado);
  // Sin correo registrado lo natural es guardarlo; con uno, no cambiarlo por accidente.
  const [modo, setModo] = useState<Modo>(registrado ? 'una_vez' : 'siempre');
  const [enviando, setEnviando] = useState(false);

  const limpio = email.trim();
  const valido = EMAIL_RE.test(limpio);
  const distinto = !!registrado && limpio !== registrado;
  const nombreDoc = documentType === 'invoices' ? 'factura' : 'boleta';

  const enviar = async () => {
    setEnviando(true);
    try {
      const res = await apiClient.post<{ message?: string }>(`/v1/${documentType}/${target.id}/send-email`, {
        email: limpio,
        guardar: modo === 'siempre',
      });
      message.success(res.data?.message || 'Correo enviado');
      onSent();
      onClose();
    } catch (err) {
      showApiError(err, 'No se pudo enviar el correo');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal
      open
      title={`Enviar ${nombreDoc} por correo`}
      onCancel={enviando ? undefined : onClose}
      maskClosable={!enviando}
      footer={[
        <Button key="cancelar" onClick={onClose} disabled={enviando}>
          Cancelar
        </Button>,
        <Button key="enviar" type="primary" icon={<MailOutlined />} loading={enviando} disabled={!valido} onClick={enviar}>
          {modo === 'siempre' ? 'Guardar y enviar' : `Enviar ${nombreDoc}`}
        </Button>,
      ]}
    >
      <div style={{ fontSize: 13, color: '#595959', marginBottom: 12 }}>
        {target.numero}
        {target.clienteNombre ? ` · ${target.clienteNombre}` : ''}
      </div>

      {registrado ? (
        <Alert type="info" showIcon style={{ marginBottom: 12 }} message={<span>Correo registrado del cliente: <strong>{registrado}</strong></span>} />
      ) : (
        <Alert type="warning" showIcon style={{ marginBottom: 12 }} message="Este cliente todavia no tiene correo registrado." />
      )}

      <label htmlFor="enviar-correo-email" style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 4 }}>
        {registrado ? 'Enviar a' : 'Correo del cliente'}
      </label>
      <Input
        id="enviar-correo-email"
        type="email"
        autoFocus
        value={email}
        placeholder="cliente@empresa.com"
        status={limpio && !valido ? 'error' : undefined}
        onChange={(e) => setEmail(e.target.value)}
        onPressEnter={() => valido && !enviando && enviar()}
      />
      {distinto && valido && (
        <div style={{ fontSize: 12, color: '#595959', marginTop: 4 }}>Escribiste un correo distinto al registrado.</div>
      )}

      <div style={{ fontSize: 13, fontWeight: 500, margin: '16px 0 8px' }}>Cuando enviar a este correo</div>
      <Radio.Group value={modo} onChange={(e) => setModo(e.target.value)} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <Radio value="siempre" style={{ alignItems: 'flex-start' }}>
          <div style={{ fontWeight: 500 }}>Enviar siempre</div>
          <div style={{ fontSize: 12, color: '#595959' }}>
            {distinto
              ? 'Reemplaza el correo registrado del cliente. Sus proximos comprobantes llegaran a esta direccion.'
              : `Guarda el correo en el cliente. Esta ${nombreDoc} y sus proximos comprobantes le llegaran automaticamente.`}
          </div>
        </Radio>
        <Radio value="una_vez" style={{ alignItems: 'flex-start' }}>
          <div style={{ fontWeight: 500 }}>Solo esta vez</div>
          <div style={{ fontSize: 12, color: '#595959' }}>
            {registrado
              ? `Envia unicamente esta ${nombreDoc}. El correo registrado del cliente no cambia.`
              : `Envia unicamente esta ${nombreDoc}. El correo no se guarda en el cliente.`}
          </div>
        </Radio>
      </Radio.Group>
    </Modal>
  );
}
