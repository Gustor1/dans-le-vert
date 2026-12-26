// Le calcul lourd de l'écran de fin, à côté de l'affichage : il ne dépend que de la graine et de la famille.
import { calculerReperes } from './reperes';

const contexte = self as unknown as { onmessage: (m: MessageEvent<{ graine: number; foyer: string }>) => void; postMessage(x: unknown): void };
contexte.onmessage = ({ data }) => contexte.postMessage(calculerReperes(data.graine, data.foyer));
