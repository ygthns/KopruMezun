import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import './index.css';
import Root from './Root.jsx';
import ContactWidget from './contact/ContactWidget.jsx';
import { openContact } from './contact/model.js';
const element = document.getElementById('root');
const path = window.location.pathname;
const guideContact = document.querySelector('[data-guide-contact-root]');
if (guideContact) {
  createRoot(guideContact).render(<StrictMode><ContactWidget path={path} language={document.documentElement.lang} /></StrictMode>);
  document.querySelector('[data-guide-contact]')?.addEventListener('click', openContact);
} else {
  const tree = <StrictMode><Root path={path} /></StrictMode>;
  if (element.hasChildNodes() && !['/', '/index.html'].includes(path)) hydrateRoot(element, tree);
  else createRoot(element).render(tree);
}
