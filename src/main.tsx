import { render } from 'preact';
import { App } from './ui/App';
import { guardDoubleTaps } from './ui/tapGuard';
import './ui/styles.css';

guardDoubleTaps();

render(<App />, document.getElementById('app')!);
