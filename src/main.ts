import '@fontsource-variable/grandstander/wght.css';
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import './ui/styles.css';
import { lancerJeu } from './ui/jeu';

lancerJeu(document.querySelector<HTMLElement>('#jeu')!);
