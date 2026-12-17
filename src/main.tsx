import { render } from 'preact';
import '@fontsource/eb-garamond/latin-400.css';
import '@fontsource/eb-garamond/latin-500.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import './styles/tokens.css';
import './styles/app.css';
import { App } from './app';
import { registerServiceWorker } from './platform';

render(<App />, document.getElementById('app')!);
registerServiceWorker();
