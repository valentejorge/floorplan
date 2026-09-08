/**
 * toolbar.js — Tool button switching + style pickers + legacy furniture modal
 */
import { setActiveTool, setFloorColor, setWallType, setActiveFurnitureType } from './tools.js';
import { closeModal } from './modal.js';
import { notify } from './notify.js';

export function bindToolbar() {
  const buttons = document.querySelectorAll('.fp-tool-btn[data-tool]');
  
  const getPanels = () => ({
    furniture: document.getElementById('furniture-catalog-panel'),
    assets: document.getElementById('assets-catalog-panel'),
    floor: document.getElementById('floor-catalog-panel') || document.getElementById('floor-color-picker'),
    wall: document.getElementById('wall-catalog-panel') || document.getElementById('wall-type-picker')
  });

  // Bind close buttons for overlay panels
  ['btn-close-floor', 'btn-close-wall', 'btn-close-assets', 'btn-close-furniture'].forEach(id => {
    document.getElementById(id)?.addEventListener('click', () => {
      const pMap = getPanels();
      Object.values(pMap).forEach(p => { if (p) p.style.display = 'none'; });
      buttons.forEach(b => b.classList.remove('active'));
      document.querySelector('.fp-tool-btn[data-tool="select"]')?.classList.add('active');
    });
  });

  buttons.forEach(btn => {
    btn.addEventListener('click', () => {
      const tool = btn.dataset.tool;

      buttons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      const titleEl = document.getElementById('right-panel-title');
      const isEditing = document.getElementById('main-layout')?.classList.contains('is-editing');
      const panels = getPanels();

      // Hide all overlay sub-views inside .fp-explorer
      ['furniture', 'floor', 'wall', 'assets'].forEach(k => {
        if (panels[k]) panels[k].style.display = 'none';
      });

      // Show the requested overlay sub-view or reset title
      if (panels[tool]) {
        panels[tool].style.display = 'flex';
      } else {
        if (titleEl) {
          titleEl.textContent = isEditing ? 'Layers' : 'Hosts';
        }
      }
      
      import('./tools.js').then(({ setActiveTool }) => {
        setActiveTool(tool);
      });
    });
  });

  document.querySelectorAll('.fp-floor-option').forEach(s => {
    s.addEventListener('click', () => {
      document.querySelectorAll('.fp-floor-option').forEach(x => x.classList.remove('active'));
      s.classList.add('active');
      setFloorColor(s.dataset.color);
    });
  });

  document.querySelectorAll('.fp-wall-option').forEach(opt => {
    opt.addEventListener('click', () => {
      document.querySelectorAll('.fp-wall-option').forEach(x => x.classList.remove('active'));
      opt.classList.add('active');
      setWallType(opt.dataset.type);
    });
  });
}

export function bindLegacyFurnitureModal() {
  const modal = document.getElementById('furniture-modal');
  if (!modal) return;

  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal(modal);
  });

  modal.querySelectorAll('.fp-furniture-card').forEach(card => {
    card.addEventListener('click', () => {
      const type = card.dataset.type;
      closeModal(modal);
      
      setActiveFurnitureType(type);
      setActiveTool('furniture');
      
      notify(`Furniture "${type}" selected. Click on canvas to place it.`, 'info');
      
      document.querySelectorAll('.fp-tool-btn').forEach(b => b.classList.remove('active'));
      document.querySelector('.fp-tool-btn[data-tool="furniture"]')?.classList.add('active');
    });
  });
}
