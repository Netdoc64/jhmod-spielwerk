import { starte } from '../../kit/start.mjs';
import spiel from './spiel.json' with { type: 'json' };
import anschluss from './anschluss.json' with { type: 'json' };
import { bauen } from './welt.mjs';

starte({ spiel, anschluss, bauen });
