(function(){
      // Require admin session
      try {
        if (!sessionStorage.getItem('adminLoggedIn')) { location.href = 'admin.html'; return; }
      } catch(e){ location.href = 'admin.html'; return; }

      const email = sessionStorage.getItem('adminEmail') || '';
      document.getElementById('adminEmailDisplay').textContent = email;

      const navUpdates = document.getElementById('navUpdates');
      const navHistory = document.getElementById('navHistory');
      const navUsers = document.getElementById('navUsers');
      const navProducts = document.getElementById('navProducts'); // new
      const content = document.getElementById('contentArea');
      const quick = document.getElementById('quickList');

      // load persisted data (localStorage)
      function loadStored(key, fallback){ try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; } catch(e){ return fallback; } }
      function saveStored(key, value){ try { localStorage.setItem(key, JSON.stringify(value)); } catch(e){} }

      // sample data (will be merged with stored)
      let updates = loadStored('admin_updates', [
        { id:1, text:'Launched Q4 campaign', time: new Date().toLocaleString() },
        { id:2, text:'Newsletter template updated', time: new Date().toLocaleString() }
      ]);
      let history = loadStored('admin_history', [
        { id:1, action:'Admin login', time:new Date().toLocaleString() }
      ]);
      // users are persisted to 'site_users' and used later by the public login
      let users = loadStored('site_users', [
        { id:'u1', name:'Alice', email:'alice@example.com', role:'editor', password: 'Password1' },
        { id:'u2', name:'Bob', email:'bob@example.com', role:'viewer', password: 'Password2' }
      ]);

      // products persisted to 'site_products'
      let products = loadStored('site_products', [
        // sample product assigned to Alice (u1)
        { id: 'prod1', name: 'Demo Speaker', sku: 'DS-01', desc: 'Demo product', ownerId: 'u1', created: new Date().toLocaleString() }
      ]);

      function persistAll(){
        saveStored('admin_updates', updates);
        saveStored('admin_history', history);
        saveStored('site_users', users);
        saveStored('site_products', products);
      }

      function setActive(btn){
        [navUpdates,navHistory,navUsers, navProducts].forEach(b=>b && b.classList.remove('active'));
        btn.classList.add('active');
      }

      // new: remove user helper
      function removeUser(id){
        const u = users.find(x => x.id === id);
        if (!u) return;
        if (!confirm('Remove ' + u.name + '?')) return;
        // optionally reassign or delete user's products
        const owned = products.filter(p => p.ownerId === id);
        if (owned.length) {
          if (!confirm(`${u.name} owns ${owned.length} product(s). Removing this user will unassign those products. Continue?`)) return;
          products = products.map(p => p.ownerId === id ? Object.assign({}, p, { ownerId: null }) : p);
        }
        users = users.filter(x => x.id !== id);
        history.unshift({ id: Date.now(), action: 'Removed user ' + u.name, time: new Date().toLocaleTimeString() });
        persistAll();
        renderUsers();
        renderQuick();
      }

      // PRODUCTS: add / edit / remove / assign

      function showAddProductForm(){
        setActive(navProducts);
        const formWrap = document.createElement('div');
        formWrap.innerHTML = `
          <h3 style="margin-top:0">Create product & assign to user</h3>
          <div style="display:grid;gap:8px">
            <input id="prodName" placeholder="Product name" />
            <input id="prodSku" placeholder="SKU" />
            <input id="prodDesc" placeholder="Short description" />
            <select id="prodOwner">
              <option value="">Unassigned</option>
              ${users.map(u=>`<option value="${u.id}">${escapeHtml(u.name)} — ${escapeHtml(u.email)}</option>`).join('')}
            </select>
            <div style="display:flex;gap:8px;margin-top:8px">
              <button id="cancelProd" class="btn ghost">Cancel</button>
              <button id="confirmProd" class="btn">Create product</button>
            </div>
            <div id="addProdMsg" class="small" style="margin-top:6px"></div>
          </div>
        `;
        content.innerHTML = '';
        content.appendChild(formWrap);

        document.getElementById('cancelProd').addEventListener('click', renderProducts);
        document.getElementById('confirmProd').addEventListener('click', ()=>{
          const name = document.getElementById('prodName').value.trim();
          const sku = document.getElementById('prodSku').value.trim();
          const desc = document.getElementById('prodDesc').value.trim();
          const ownerId = document.getElementById('prodOwner').value || null;
          const msg = document.getElementById('addProdMsg');

          if (!name) { msg.textContent = 'Product name required.'; return; }
          if (!sku) { msg.textContent = 'SKU required.'; return; }
          // prevent duplicate SKU
          if (products.find(p => p.sku && p.sku.toLowerCase() === sku.toLowerCase())) { msg.textContent = 'SKU already exists.'; return; }

          const id = 'prod' + Date.now();
          products.unshift({ id, name, sku, desc, ownerId, created: new Date().toLocaleString() });
          history.unshift({ id:Date.now(), action: 'Created product ' + name + (ownerId ? ` and assigned to ${ownerId}` : ''), time: new Date().toLocaleTimeString() });
          persistAll();
          renderProducts();
          renderQuick();
        });
      }

      function renderProducts(){
        setActive(navProducts);
        content.innerHTML = '<h2 style="margin-top:0">Products</h2>';
        const actionsBar = document.createElement('div');
        actionsBar.style.display = 'flex';
        actionsBar.style.gap = '8px';
        actionsBar.style.marginBottom = '12px';

        const addBtn = document.createElement('button');
        addBtn.className = 'btn';
        addBtn.textContent = 'Create product';
        addBtn.addEventListener('click', showAddProductForm);

        const exportBtn = document.createElement('button');
        exportBtn.className = 'btn ghost';
        exportBtn.textContent = 'Export products';
        exportBtn.addEventListener('click', ()=>{
          const csv = products.map(p => [p.name, p.sku, p.desc, (users.find(u=>u.id===p.ownerId)||{email:''}).email, p.created].map(v=>'"'+String(v||'').replace(/"/g,'""')+'"').join(',')).join('\n');
          const blob = new Blob([csv], { type: 'text/csv' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a'); a.href = url; a.download = 'products.csv'; a.click();
          URL.revokeObjectURL(url);
        });

        actionsBar.appendChild(addBtn);
        actionsBar.appendChild(exportBtn);
        content.appendChild(actionsBar);

        const list = document.createElement('div');
        list.className = 'list';
        products.forEach(p=>{
          const owner = users.find(u=>u.id === p.ownerId);
          const ownerLabel = owner ? `${owner.name} — ${owner.email}` : 'Unassigned';
          const el = document.createElement('div');
          el.className = 'item';
          el.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px">
              <div>
                <div style="font-weight:700">${escapeHtml(p.name)} <span class="small">(${escapeHtml(p.sku)})</span></div>
                <div class="small">${escapeHtml(p.desc || '')}</div>
                <div class="small" style="margin-top:6px">Owner: ${escapeHtml(ownerLabel)}</div>
              </div>
              <div style="display:flex;gap:8px;align-items:center">
                <button class="btn ghost" data-action="assign" data-id="${p.id}">Assign</button>
                <button class="btn ghost" data-action="edit" data-id="${p.id}">Edit</button>
                <button class="btn" data-action="remove" data-id="${p.id}">Remove</button>
              </div>
            </div>
          `;
          list.appendChild(el);
        });

        // attach handlers
        list.querySelectorAll('button').forEach(btn=>{
          btn.addEventListener('click', (e)=>{
            const id = e.currentTarget.getAttribute('data-id');
            const act = e.currentTarget.getAttribute('data-action');
            const p = products.find(x=>x.id===id);
            if (!p) return;
            if (act === 'remove') {
              if (!confirm('Remove product '+p.name+'?')) return;
              products = products.filter(x=>x.id !== id);
              history.unshift({ id:Date.now(), action:'Removed product '+p.name, time:new Date().toLocaleTimeString() });
              persistAll();
              renderProducts();
              renderQuick();
            } else if (act === 'edit') {
              const newName = prompt('Product name', p.name);
              if (newName === null) return;
              const newSku = prompt('SKU', p.sku) || p.sku;
              const newDesc = prompt('Description', p.desc || '') || '';
              p.name = newName;
              p.sku = newSku;
              p.desc = newDesc;
              history.unshift({ id:Date.now(), action:'Edited product '+p.name, time:new Date().toLocaleTimeString() });
              persistAll();
              renderProducts();
              renderQuick();
            } else if (act === 'assign') {
              // show small assign dialog
              const opt = prompt('Enter user email to assign (leave empty to unassign):\n' + users.map(u=>u.email).join(', '), (users.find(u=>u.id===p.ownerId)||{}).email || '');
              if (opt === null) return;
              const email = (opt||'').trim().toLowerCase();
              if (!email) {
                p.ownerId = null;
              } else {
                const u = users.find(x=>x.email.toLowerCase() === email);
                if (!u) { alert('No user with that email'); return; }
                p.ownerId = u.id;
              }
              history.unshift({ id:Date.now(), action:(p.ownerId ? 'Assigned product '+p.name+' to '+(users.find(u=>u.id===p.ownerId)||{}).name : 'Unassigned product '+p.name), time:new Date().toLocaleTimeString() });
              persistAll();
              renderProducts();
              renderQuick();
            }
          });
        });

        content.appendChild(list);
      }

      function renderUpdates(){
        setActive(navUpdates);
        content.innerHTML = '<h2 style="margin-top:0">Updates</h2>';
        const list = document.createElement('div');
        list.className = 'list';
        updates.forEach(u=>{
          const el = document.createElement('div');
          el.className = 'item';
          el.innerHTML = '<div style="font-weight:600">'+escapeHtml(u.text)+'</div><div class="small">'+escapeHtml(u.time)+'</div>';
          list.appendChild(el);
        });
        const addBtn = document.createElement('button');
        addBtn.className = 'btn';
        addBtn.textContent = 'Add update';
        addBtn.style.marginTop = '12px';
        addBtn.addEventListener('click', ()=>{
          const txt = prompt('Enter update text:');
          if (!txt) return;
          updates.unshift({ id:Date.now(), text: txt, time: new Date().toLocaleString() });
          history.unshift({ id:Date.now(), action: 'Added update', time: new Date().toLocaleTimeString() });
          persistAll();
          renderUpdates();
          renderQuick();
        });
        content.appendChild(list);
        content.appendChild(addBtn);
      }

      function renderHistory(){
        setActive(navHistory);
        content.innerHTML = '<h2 style="margin-top:0">History</h2>';
        const list = document.createElement('div');
        list.className = 'list';
        history.forEach(h=>{
          const el = document.createElement('div');
          el.className = 'item';
          el.innerHTML = '<div>'+escapeHtml(h.action)+'</div><div class="small">'+escapeHtml(h.time)+'</div>';
          list.appendChild(el);
        });
        content.appendChild(list);
      }

      // Add user flow: shows a small form in the content area
      function showAddUserForm(){
        const formWrap = document.createElement('div');
        formWrap.innerHTML = `
          <h3 style="margin-top:0">Add new user</h3>
          <div style="display:grid;gap:8px">
            <input id="newName" placeholder="Full name" />
            <input id="newEmail" placeholder="Email" />
            <input id="newPassword" placeholder="Password" />
            <select id="newRole">
              <option value="viewer">viewer</option>
              <option value="editor">editor</option>
              <option value="admin">admin</option>
            </select>
            <div style="display:flex;gap:8px;margin-top:8px">
              <button id="cancelAdd" class="btn ghost">Cancel</button>
              <button id="confirmAdd" class="btn">Add user</button>
            </div>
            <div id="addUserMsg" class="small" style="margin-top:6px"></div>
          </div>
        `;
        content.innerHTML = '';
        content.appendChild(formWrap);

        document.getElementById('cancelAdd').addEventListener('click', renderUsers);
        document.getElementById('confirmAdd').addEventListener('click', ()=>{
          const n = document.getElementById('newName').value.trim();
          const e = document.getElementById('newEmail').value.trim().toLowerCase();
          const p = document.getElementById('newPassword').value;
          const r = document.getElementById('newRole').value;
          const msg = document.getElementById('addUserMsg');

          if (!n) { msg.textContent = 'Name is required.'; return; }
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) { msg.textContent = 'Valid email required.'; return; }
          if (!p || p.length < 6) { msg.textContent = 'Password (min 6 chars) required.'; return; }
          if (users.find(u=>u.email === e)) { msg.textContent = 'A user with that email already exists.'; return; }

          const id = 'u' + Date.now();
          users.unshift({ id, name: n, email: e, role: r, password: p });
          history.unshift({ id:Date.now(), action: 'Added user ' + n, time: new Date().toLocaleTimeString() });
          persistAll();
          renderUsers();
          renderQuick();
        });
      }

      function renderUsers(){
        setActive(navUsers);
        content.innerHTML = '<h2 style="margin-top:0">User Management</h2>';
        const actionsBar = document.createElement('div');
        actionsBar.style.display = 'flex';
        actionsBar.style.gap = '8px';
        actionsBar.style.marginBottom = '12px';

        const addBtn = document.createElement('button');
        addBtn.className = 'btn';
        addBtn.textContent = 'Add user';
        addBtn.addEventListener('click', showAddUserForm);

        const importBtn = document.createElement('button');
        importBtn.className = 'btn ghost';
        importBtn.textContent = 'Export CSV';
        importBtn.addEventListener('click', ()=> {
          // simple CSV export (no passwords in export for safety)
          const csv = users.map(u => [u.name, u.email, u.role].map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\n');
          const blob = new Blob([csv], { type: 'text/csv' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a'); a.href = url; a.download = 'users.csv'; a.click();
          URL.revokeObjectURL(url);
        });

        actionsBar.appendChild(addBtn);
        actionsBar.appendChild(importBtn);
        content.appendChild(actionsBar);

        const list = document.createElement('div');
        list.className = 'list';
        users.forEach(u=>{
          const el = document.createElement('div');
          el.className = 'item';
          el.innerHTML = `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:12px">
              <div>
                <div style="font-weight:700">${escapeHtml(u.name)} <span class="small">(${escapeHtml(u.role)})</span></div>
                <div class="small">${escapeHtml(u.email)}</div>
              </div>
              <div style="display:flex;gap:8px;align-items:center">
                <button class="btn ghost" data-action="edit" data-id="${u.id}">Edit</button>
                <button class="btn" data-action="remove" data-id="${u.id}">Remove</button>
              </div>
            </div>
          `;
          list.appendChild(el);
        });

        // attach handlers
        list.querySelectorAll('button').forEach(btn=>{
          btn.addEventListener('click', (e)=>{
            const id = e.currentTarget.getAttribute('data-id');
            const act = e.currentTarget.getAttribute('data-action');
            const u = users.find(x=>x.id===id);
            if (!u) return;
            if (act === 'remove') {
              // use dedicated removeUser method
              removeUser(id);
            } else if (act === 'edit') {
              // simple inline edit via prompt (for demo)
              const newName = prompt('Edit name', u.name);
              if (newName === null) return;
              const newRole = prompt('Role (viewer/editor/admin)', u.role) || u.role;
              u.name = newName;
              u.role = newRole;
              history.unshift({ id:Date.now(), action:'Edited user '+u.name, time:new Date().toLocaleTimeString() });
              persistAll();
              renderUsers();
              renderQuick();
            }
          });
        });

        content.appendChild(list);
      }

      function renderQuick(){
        quick.innerHTML = '';
        const ucount = document.createElement('div'); ucount.className='item'; ucount.textContent = 'Users: ' + users.length;
        const upcount = document.createElement('div'); upcount.className='item'; upcount.textContent = 'Updates: ' + updates.length;
        const pcount = document.createElement('div'); pcount.className='item'; pcount.textContent = 'Products: ' + products.length;
        quick.appendChild(ucount); quick.appendChild(upcount); quick.appendChild(pcount);
      }

      function escapeHtml(s){ return String(s).replace(/[&<>"']/g, c=>({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])); }

      navUpdates.addEventListener('click', renderUpdates);
      navHistory.addEventListener('click', renderHistory);
      navUsers.addEventListener('click', renderUsers);
      navProducts && navProducts.addEventListener('click', renderProducts);

      document.getElementById('logout').addEventListener('click', ()=>{
        if (!confirm('Logout admin?')) return;
        try { sessionStorage.removeItem('adminLoggedIn'); sessionStorage.removeItem('adminEmail'); } catch(e){}
        location.href = 'admin.html';
      });

      // initial
      renderUpdates();
      renderQuick();
      history.unshift({ id:Date.now(), action: 'Admin accessed portal', time: new Date().toLocaleString() });
      persistAll();
    })();
