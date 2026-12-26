/**
 * navigator/properties-modal.js — Rename and re-parent location properties dialog.
 */
import { api } from '../api.js';
import { notify } from '../notify.js';
import { closeModal } from '../modal.js';

/**
 * Opens `#fp-properties-modal` for renaming or moving a building, floor, or room.
 */
export function openLocationPropertiesModal({ type, id, oldName, mapTree, onSaved }) {
  const modal = document.getElementById('fp-properties-modal');
  if (!modal || !mapTree) return;

  const nameInput = document.getElementById('prop-name-input');
  const parentSelect = document.getElementById('prop-parent-select');
  const parentGroup = document.getElementById('prop-parent-group');

  nameInput.value = oldName;
  parentSelect.innerHTML = '';

  let currentParentId = null;

  if (type === 'building') {
    parentGroup.style.display = 'none';
  } else if (type === 'floor') {
    parentGroup.style.display = 'block';
    const b = mapTree.buildings.find((building) => building.floors.some((f) => String(f.id) === String(id)));
    if (b) currentParentId = b.id;

    mapTree.buildings.forEach((building) => {
      const opt = document.createElement('option');
      opt.value = building.id;
      opt.textContent = building.name;
      if (String(building.id) === String(currentParentId)) opt.selected = true;
      parentSelect.appendChild(opt);
    });
  } else if (type === 'room') {
    parentGroup.style.display = 'block';
    mapTree.buildings.forEach((b) => {
      b.floors.forEach((f) => {
        if (f.rooms && f.rooms.some((r) => String(r.id) === String(id))) {
          currentParentId = f.id;
        }
      });
    });

    mapTree.buildings.forEach((b) => {
      b.floors.forEach((f) => {
        const opt = document.createElement('option');
        opt.value = f.id;
        opt.textContent = `${b.name} > ${f.name}`;
        if (String(f.id) === String(currentParentId)) opt.selected = true;
        parentSelect.appendChild(opt);
      });
    });
  }

  modal.classList.add('visible');
  setTimeout(() => {
    nameInput.focus();
    nameInput.select();
  }, 100);

  const btnCancel = document.getElementById('btn-cancel-prop');
  const btnSave = document.getElementById('btn-save-prop');

  const cleanup = () => {
    btnCancel?.replaceWith(btnCancel.cloneNode(true));
    btnSave?.replaceWith(btnSave.cloneNode(true));
  };

  const closeFunc = () => {
    cleanup();
    closeModal(modal);
  };

  btnCancel?.addEventListener('click', closeFunc);

  const headerCloseBtn = document.getElementById('prop-close-header-btn');
  if (headerCloseBtn) headerCloseBtn.onclick = closeFunc;

  modal.onclick = (e) => {
    if (e.target === modal) closeFunc();
  };

  btnSave?.addEventListener('click', async () => {
    btnSave.disabled = true;
    btnSave.innerText = 'Saving...';
    const newName = nameInput.value.trim();
    const newParentId = parseInt(parentSelect.value, 10);

    let didChange = false;
    try {
      if (newName && newName !== oldName) {
        await api('manage_tree.php', {
          method: 'POST',
          body: JSON.stringify({ action: 'rename', id, name: newName }),
        });
        didChange = true;
      }

      if (type !== 'building' && newParentId && String(newParentId) !== String(currentParentId)) {
        await api('manage_tree.php', {
          method: 'POST',
          body: JSON.stringify({ action: 'move', id, parent_id: newParentId }),
        });
        didChange = true;
      }

      if (didChange) {
        notify('Properties updated successfully', 'success');
        if (onSaved) await onSaved();
      }
    } catch (err) {
      notify('Error updating properties: ' + err.message, 'error');
    }

    btnSave.disabled = false;
    btnSave.innerText = 'Save';
    closeFunc();
  });
}
