import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { readJson, writeJson } from '../offline/storage';
import { bytesToBase64, encodeReceipt } from './escpos';

// Native TCP printing only works in a dev/production build (not Expo Go / web).
const isExpoGo = Constants.appOwnership === 'expo';
export const thermalSupported = Platform.OS !== 'web' && !isExpoGo;

export interface PrinterConfig {
  mode: 'off' | 'network';
  host: string;
  port: number;
}

const KEY = 'noteme.printer';

export async function getPrinterConfig(): Promise<PrinterConfig> {
  return (await readJson<PrinterConfig>(KEY)) ?? { mode: 'off', host: '', port: 9100 };
}

export async function savePrinterConfig(cfg: PrinterConfig): Promise<void> {
  await writeJson(KEY, cfg);
}

/** Send raw bytes to a network (LAN) ESC/POS printer over TCP. */
async function sendBytes(host: string, port: number, bytes: number[]): Promise<void> {
  // Lazy import so Expo Go / web (no native module) never evaluate it.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mod: any = await import('react-native-tcp-socket');
  const TcpSocket = mod.default ?? mod;
  const payload = bytesToBase64(bytes);

  return new Promise<void>((resolve, reject) => {
    let settled = false;
    const done = (err?: Error) => {
      if (settled) return;
      settled = true;
      if (err) reject(err);
      else resolve();
    };
    const client = TcpSocket.createConnection({ host, port, tls: false }, () => {
      client.write(payload, 'base64');
      client.end();
    });
    client.on('error', (e: Error) => done(e));
    client.on('close', () => done());
    setTimeout(() => {
      try {
        client.destroy();
      } catch {
        /* ignore */
      }
      done(new Error('Tempo de ligação à impressora esgotado'));
    }, 8000);
  });
}

/** Print a receipt's text on the configured thermal printer. */
export async function printReceiptText(text: string): Promise<void> {
  if (!thermalSupported) {
    throw new Error('A impressão térmica requer um build de desenvolvimento (não funciona no Expo Go).');
  }
  const cfg = await getPrinterConfig();
  if (cfg.mode !== 'network' || !cfg.host) {
    throw new Error('Impressora não configurada. Defina o IP em Configurar impressora.');
  }
  await sendBytes(cfg.host, cfg.port || 9100, encodeReceipt(text));
}
