document.addEventListener('DOMContentLoaded', async () => {
  // Profiles Management State
  let profiles = [];
  let activeProfileId = null;

  const projectSelect = document.getElementById('project-profile-select');
  const btnAddProject = document.getElementById('btn-add-project');

  // Input Elements
  const siteTitleInput = document.getElementById('site-title-input');
  const siteUrlInput = document.getElementById('site-url-input');
  const ghostUrlInput = document.getElementById('ghost-url-input');
  const dockerContainerNameInput = document.getElementById('docker-container-name-input');
  const dockerPortInput = document.getElementById('docker-port-input');
  const dockerVolumeInput = document.getElementById('docker-volume-input');
  const githubRepoInput = document.getElementById('github-repo-input');
  const giscusRepoInput = document.getElementById('giscus-repo-input');
  const layoutIndexCodeInput = document.getElementById('layout-index-code-input');
  const layoutPostCodeInput = document.getElementById('layout-post-code-input');
  const chkAutoAffiliate = document.getElementById('chk-auto-affiliate');
  const affiliateDomainsInput = document.getElementById('affiliate-domains-input');
  const chkAutoFormRedirect = document.getElementById('chk-auto-form-redirect');
  const formRedirectUrlInput = document.getElementById('form-redirect-url-input');

  // Sync Data Volume default when Container Name is edited
  if (dockerContainerNameInput && dockerVolumeInput) {
    dockerContainerNameInput.addEventListener('input', (e) => {
      const containerName = e.target.value.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
      if (containerName) {
        dockerVolumeInput.value = `ghost_vol_${containerName}`;
      }
    });
  }

  async function loadAllProfiles() {
    if (window.ghostAppAPI) {
      profiles = await window.ghostAppAPI.loadProfiles();
    } else {
      profiles = [
        { id: 'p1', name: 'Project A (Main Blog)', containerName: 'ghost-blog-proj-a', port: 2368, volumeName: 'ghost_vol_proj_a', siteTitle: 'Main Project Blog', siteUrl: 'https://user.github.io/blog-a', githubRepo: 'https://github.com/user/blog-a.git' }
      ];
    }
    profiles.forEach(p => {
      if (!p.postTemplates) {
        p.postTemplates = [];
      }
    });
    renderProjectSelect();
  }

  function renderProjectSelect(preserveActive = false) {
    if (!projectSelect) return;
    const selectedId = preserveActive && activeProfileId ? activeProfileId : null;
    projectSelect.innerHTML = '';
    profiles.forEach(p => {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.name;
      projectSelect.appendChild(opt);
    });

    if (selectedId && profiles.some(p => p.id === selectedId)) {
      activeProfileId = selectedId;
      projectSelect.value = selectedId;
    } else if (profiles.length > 0) {
      activeProfileId = profiles[0].id;
      applyActiveProfile(profiles[0]);
    }
  }

  function applyActiveProfile(p) {
    if (!p) return;
    const containerSlug = (p.containerName || `ghost-${p.id}`).toLowerCase().replace(/[^a-z0-9]/g, '_');
    
    if (siteTitleInput) siteTitleInput.value = p.siteTitle || p.name;
    if (siteUrlInput) siteUrlInput.value = p.siteUrl || '';
    if (ghostUrlInput) ghostUrlInput.value = `http://localhost:${p.port || 2368}`;
    const ghostKeyInput = document.getElementById('ghost-key-input');
    if (ghostKeyInput) ghostKeyInput.value = p.ghostApiKey || '';
    const customOutputDirInput = document.getElementById('custom-output-dir-input');
    if (customOutputDirInput) customOutputDirInput.value = p.outputDir || '';
    if (dockerContainerNameInput) dockerContainerNameInput.value = p.containerName || `ghost-${p.id}`;
    if (dockerPortInput) dockerPortInput.value = p.port || 2368;
    if (dockerVolumeInput) dockerVolumeInput.value = p.volumeName || `ghost_vol_${containerSlug}`;
    if (githubRepoInput) githubRepoInput.value = p.githubRepo || '';
    if (giscusRepoInput) giscusRepoInput.value = p.giscusRepo || '';
    if (layoutIndexCodeInput) {
      layoutIndexCodeInput.value = p.customIndexLayoutHtml || p.customLayoutHtml || '';
    }
    if (layoutPostCodeInput) {
      layoutPostCodeInput.value = p.customPostLayoutHtml || p.customLayoutHtml || '';
    }

    if (chkAutoAffiliate) chkAutoAffiliate.checked = p.enableAffiliateAutoTag !== false;
    if (affiliateDomainsInput) affiliateDomainsInput.value = p.affiliateDomains || 'amazon.com, amzn.to, bestbuy.com, shareasale.com, partnerstack.com';
    if (chkAutoFormRedirect) chkAutoFormRedirect.checked = p.enableFormRedirect === true;
    if (formRedirectUrlInput) formRedirectUrlInput.value = p.formRedirectUrl || '';
    renderPostTemplatesList(p);

    checkDocker();
  }

  function saveCurrentProfileData() {
    const p = profiles.find(item => item.id === activeProfileId);
    if (!p) return;
    p.siteTitle = siteTitleInput.value;
    p.siteUrl = siteUrlInput.value;
    const ghostKeyInput = document.getElementById('ghost-key-input');
    if (ghostKeyInput) p.ghostApiKey = ghostKeyInput.value;
    const customOutputDirInput = document.getElementById('custom-output-dir-input');
    if (customOutputDirInput) p.outputDir = customOutputDirInput.value.trim();
    p.containerName = dockerContainerNameInput.value;
    p.port = parseInt(dockerPortInput.value) || 2368;
    p.volumeName = dockerVolumeInput.value;
    p.githubRepo = githubRepoInput.value;
    p.giscusRepo = giscusRepoInput.value;
    p.customIndexLayoutHtml = layoutIndexCodeInput ? layoutIndexCodeInput.value : '';
    p.customPostLayoutHtml = layoutPostCodeInput ? layoutPostCodeInput.value : '';
    p.customLayoutHtml = p.customPostLayoutHtml; // fallback for backwards compatibility

    p.enableAffiliateAutoTag = chkAutoAffiliate ? chkAutoAffiliate.checked : true;
    p.affiliateDomains = affiliateDomainsInput ? affiliateDomainsInput.value : '';
    p.enableFormRedirect = chkAutoFormRedirect ? chkAutoFormRedirect.checked : false;
    p.formRedirectUrl = formRedirectUrlInput ? formRedirectUrlInput.value : '';

    if (window.ghostAppAPI) {
      window.ghostAppAPI.saveProfiles(profiles);
    }
  }

  if (projectSelect) {
    projectSelect.addEventListener('change', (e) => {
      saveCurrentProfileData();
      activeProfileId = e.target.value;
      const selected = profiles.find(p => p.id === activeProfileId);
      applyActiveProfile(selected);
    });
  }

  // Add Project Modal elements
  const addProjectModal = document.getElementById('add-project-modal');
  const newProjectNameInput = document.getElementById('new-project-name-input');
  const btnCancelModal = document.getElementById('btn-cancel-modal');
  const btnConfirmAddProject = document.getElementById('btn-confirm-add-project');

  function openAddProjectModal() {
    if (addProjectModal && newProjectNameInput) {
      newProjectNameInput.value = '';
      newProjectNameInput.style.borderColor = '#334155';
      addProjectModal.style.display = 'flex';
      setTimeout(() => newProjectNameInput.focus(), 50);
    }
  }

  function closeAddProjectModal() {
    if (addProjectModal) {
      addProjectModal.style.display = 'none';
    }
  }

  function handleCreateNewProject() {
    if (!newProjectNameInput) return;
    const name = newProjectNameInput.value.trim();
    if (!name) {
      newProjectNameInput.style.borderColor = '#ef4444';
      return;
    }
    newProjectNameInput.style.borderColor = '#334155';

    saveCurrentProfileData();
    const slug = name.toLowerCase().replace(/[^a-z0-9]/g, '-');
    const volSlug = name.toLowerCase().replace(/[^a-z0-9]/g, '_');
    const nextPort = 2368 + profiles.length;
    const newProf = {
      id: `proj_${Date.now()}`,
      name: name,
      containerName: slug,
      port: nextPort,
      volumeName: `ghost_vol_${volSlug}`,
      siteTitle: name,
      siteUrl: `https://username.github.io/${slug}`,
      githubRepo: `https://github.com/username/${slug}.git`,
      giscusRepo: '',
      customLayoutHtml: '',
      customIndexLayoutHtml: '',
      customPostLayoutHtml: '',
      postTemplates: []
    };
    profiles.push(newProf);
    if (window.ghostAppAPI) window.ghostAppAPI.saveProfiles(profiles);
    activeProfileId = newProf.id;
    renderProjectSelect(true);
    applyActiveProfile(newProf);
    closeAddProjectModal();
  }

  if (btnAddProject) {
    btnAddProject.addEventListener('click', openAddProjectModal);
  }

  if (btnCancelModal) {
    btnCancelModal.addEventListener('click', closeAddProjectModal);
  }

  if (btnConfirmAddProject) {
    btnConfirmAddProject.addEventListener('click', handleCreateNewProject);
  }

  if (newProjectNameInput) {
    newProjectNameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleCreateNewProject();
      if (e.key === 'Escape') closeAddProjectModal();
    });
  }

  // Navigation Tabs
  const navItems = document.querySelectorAll('.nav-item');
  const tabPanes = document.querySelectorAll('.tab-pane');
  const pageTitle = document.getElementById('page-title');
  const pageSubtitle = document.getElementById('page-subtitle');

  const titles = {
    'tab-overview': { title: 'StaticGhost', sub: 'Manage Ghost locally or convert to static GitHub Pages with custom layout ingestion.' },
    'tab-mode-a': { title: 'Mode A: Local Ghost (Docker)', sub: 'Run Ghost in a dedicated, loopback-scoped Docker container with persistent volumes.' },
    'tab-tunnel': { title: 'Cloudflare Tunnel (Pro)', sub: 'Manual terminal command setup for Community Edition; 1-click managed background tunnels in StaticGhost Pro.' },
    'tab-mode-b': { title: 'Mode B: Static Site Exporter', sub: 'Convert Ghost posts into zero-cost, static HTML pages for GitHub Pages.' },
    'tab-ingestion': { title: 'Design & Logo Ingestion Manager', sub: 'Match your main website styling by wrapping Ghost content inside custom layout templates.' },
    'tab-affiliates': { title: 'Affiliate Links & Automation', sub: 'Tag external product links automatically with rel="sponsored nofollow" for SEO compliance.' },
    'tab-deploy': { title: 'GitHub Pages Publisher', sub: 'Deploy exported static HTML blog directly to GitHub Pages.' },
    'tab-donate': { title: 'Support Open Source Development', sub: 'Give back to the open-source community and maintainers sustaining the ecosystem.' }
  };

  function switchTab(targetId) {
    navItems.forEach(item => item.classList.toggle('active', item.dataset.tab === targetId));
    tabPanes.forEach(pane => pane.classList.toggle('active', pane.id === targetId));
    if (titles[targetId]) {
      pageTitle.textContent = titles[targetId].title;
      pageSubtitle.textContent = titles[targetId].sub;
    }
    const headerLogo = document.getElementById('app-header-logo');
    if (headerLogo) {
      headerLogo.style.display = (targetId === 'tab-overview') ? 'block' : 'none';
    }
  }

  navItems.forEach(item => {
    item.addEventListener('click', () => switchTab(item.dataset.tab));
  });

  document.querySelectorAll('.switch-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.target));
  });

  // Docker Container Status Check
  const dockerInfoBox = document.getElementById('docker-info-box');
  const dockerFeedbackBox = document.getElementById('docker-feedback-box');

  function setDockerFeedback(message, isError = false) {
    if (!dockerFeedbackBox) return;
    if (!message) {
      dockerFeedbackBox.style.display = 'none';
      dockerFeedbackBox.textContent = '';
      return;
    }
    dockerFeedbackBox.style.display = 'block';
    dockerFeedbackBox.textContent = message;
    dockerFeedbackBox.style.borderColor = isError ? '#ef4444' : '#334155';
  }

  // Render one line per container. textContent per line, never innerHTML:
  // container names are user input and this is a renderer process.
  function setDockerStatusLines(lines) {
    if (!dockerInfoBox) return;
    dockerInfoBox.textContent = '';
    lines.filter(Boolean).forEach((line) => {
      const row = document.createElement('div');
      row.textContent = line;
      dockerInfoBox.appendChild(row);
    });
  }

  // File Browser Timer UI State & Controls
  const btnBrowseFiles = document.getElementById('btn-browse-files');
  const btnExtendFb = document.getElementById('btn-extend-fb');
  const btnStopFb = document.getElementById('btn-stop-fb');
  const fbTimerBadge = document.getElementById('fb-timer-badge');

  let activeFbDeadline = null;
  let fbCountdownInterval = null;

  function formatMMSS(ms) {
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  function updateFbTimerUI(running, remainingMs, canExtend, deadline) {
    if (!running || remainingMs <= 0) {
      if (fbCountdownInterval) {
        clearInterval(fbCountdownInterval);
        fbCountdownInterval = null;
      }
      activeFbDeadline = null;

      if (btnBrowseFiles) {
        btnBrowseFiles.textContent = '📂 Browse Volume Files';
        btnBrowseFiles.style.display = 'inline-block';
      }
      if (btnExtendFb) btnExtendFb.style.display = 'none';
      if (btnStopFb) btnStopFb.style.display = 'none';
      if (fbTimerBadge) {
        fbTimerBadge.style.display = 'none';
        fbTimerBadge.textContent = '';
      }
      return;
    }

    activeFbDeadline = deadline || (Date.now() + remainingMs);

    if (btnBrowseFiles) {
      btnBrowseFiles.textContent = '📂 Open Web File Browser';
      btnBrowseFiles.style.display = 'inline-block';
    }
    if (btnExtendFb) {
      btnExtendFb.style.display = 'inline-block';
      btnExtendFb.disabled = (canExtend === false);
      btnExtendFb.title = (canExtend === false) ? 'Maximum 2-hour session limit reached' : 'Extend session by 15 minutes';
    }
    if (btnStopFb) btnStopFb.style.display = 'inline-block';
    if (fbTimerBadge) {
      fbTimerBadge.style.display = 'inline-block';
      fbTimerBadge.textContent = `⏱ ${formatMMSS(remainingMs)} remaining`;
    }

    if (!fbCountdownInterval) {
      fbCountdownInterval = setInterval(() => {
        if (!activeFbDeadline) {
          updateFbTimerUI(false, 0, false, null);
          return;
        }
        const rem = Math.max(0, activeFbDeadline - Date.now());
        if (rem <= 0) {
          updateFbTimerUI(false, 0, false, null);
          checkDocker();
        } else if (fbTimerBadge) {
          fbTimerBadge.textContent = `⏱ ${formatMMSS(rem)} remaining`;
        }
      }, 1000);
    }
  }

  async function checkFileBrowserStatus() {
    if (!window.ghostAppAPI || !dockerContainerNameInput) return;
    const port = parseInt(dockerPortInput.value) || 2368;
    const fbStatus = await window.ghostAppAPI.filebrowserStatus(dockerContainerNameInput.value, port);
    updateFbTimerUI(fbStatus.running, fbStatus.remainingMs, fbStatus.canExtend, fbStatus.deadline);
  }

  window.addEventListener('focus', () => {
    checkFileBrowserStatus();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      checkFileBrowserStatus();
    }
  });

  if (window.ghostAppAPI && window.ghostAppAPI.onFilebrowserExpired) {
    window.ghostAppAPI.onFilebrowserExpired(() => {
      updateFbTimerUI(false, 0, false, null);
      if (dockerInfoBox) {
        setDockerStatusLines(['File browser session expired for security. Click Browse Volume Files to start a new session.']);
      }
      checkDocker();
    });
  }

  const ghostMoveBox = document.getElementById('ghost-move-box');

  async function checkDocker() {
    if (window.ghostAppAPI && dockerInfoBox && dockerContainerNameInput) {
      const port = parseInt(dockerPortInput.value) || 2368;
      const res = await window.ghostAppAPI.dockerStatus(dockerContainerNameInput.value, port);
      if (!res.installed) {
        setDockerStatusLines(['Docker CLI not detected. Please install Docker Desktop for Mode A.']);
        if (ghostMoveBox) ghostMoveBox.style.display = 'none';
      } else {
        const lines = [
          `Ghost container '${dockerContainerNameInput.value}': ${res.status} (Port ${dockerPortInput.value})${res.ghostVersion ? `, Ghost ${res.ghostVersion}` : ''}`
        ];
        if (ghostMoveBox) ghostMoveBox.style.display = /^5\./.test(res.ghostVersion) ? 'block' : 'none';
        const kept = profiles.find(item => item.id === activeProfileId)?.previousGhost;
        if (kept && kept.containerName !== dockerContainerNameInput.value) {
          lines.push(`Ghost 5 blog from before the move: container '${kept.containerName}', volume '${kept.volumeName}'`);
        }
        // Only shown once the file browser has actually been created.
        const fb = res.fileBrowser;
        if (fb && fb.exists) {
          const fbPort = fb.port ? ` (Port ${fb.port})` : '';
          lines.push(`File browser '${fb.containerName}': ${fb.status}${fbPort}`);
        }
        setDockerStatusLines(lines);
      }
      await checkFileBrowserStatus();
    }
  }

  const btnStartDocker = document.getElementById('btn-start-docker');
  if (btnStartDocker) {
    btnStartDocker.addEventListener('click', async () => {
      if (window.ghostAppAPI) {
        setDockerFeedback('Starting dedicated Docker container & volume...');
        const res = await window.ghostAppAPI.dockerStart({
          containerName: dockerContainerNameInput.value,
          port: parseInt(dockerPortInput.value) || 2368,
          volumeName: dockerVolumeInput.value
        });
        setDockerFeedback(res.message || res.error, !res.success);

        if (res.success) {
          const rawName = dockerContainerNameInput.value.trim();
          if (rawName) {
            const formattedName = rawName
              .replace(/^ghost[-_]/i, '')
              .replace(/-v6(-\d+)?$/i, '')
              .replace(/[-_]/g, ' ')
              .replace(/\b\w/g, c => c.toUpperCase());

            const p = profiles.find(item => item.id === activeProfileId);
            if (p) {
              p.name = formattedName || rawName;
              p.containerName = rawName;
              p.volumeName = dockerVolumeInput.value;
              p.port = parseInt(dockerPortInput.value) || 2368;
              if (!p.siteTitle || p.siteTitle.startsWith('Project ') || p.siteTitle === 'Main Project Blog') {
                p.siteTitle = formattedName || rawName;
                if (siteTitleInput) siteTitleInput.value = p.siteTitle;
              }
            }
          }
          saveCurrentProfileData();
          renderProjectSelect(true);
        }
        checkDocker();
      }
    });
  }

  const btnMoveGhost6 = document.getElementById('btn-move-ghost-6');
  if (btnMoveGhost6 && window.ghostAppAPI) {
    window.ghostAppAPI.onGhostMoveProgress(text => setDockerFeedback(text));
    btnMoveGhost6.addEventListener('click', async () => {
      if (!confirm('Move this project to Ghost 6?\n\nStaticGhost stops the blog, copies it, and upgrades the copy. Your Ghost 5 blog is kept. This can take several minutes.')) return;

      saveCurrentProfileData();
      const p = profiles.find(item => item.id === activeProfileId);
      // Nothing may start, stop or switch this project until the move is over.
      const locked = [btnMoveGhost6, btnStartDocker, document.getElementById('btn-stop-docker'), btnBrowseFiles,
        projectSelect, btnAddProject, dockerContainerNameInput, dockerPortInput, dockerVolumeInput].filter(Boolean);
      locked.forEach(el => { el.disabled = true; });
      try {
        const res = await window.ghostAppAPI.moveToGhost6({ containerName: p.containerName });
        if (res.success) {
          p.containerName = res.containerName;
          p.volumeName = res.volumeName;
          p.port = res.port;
          p.previousGhost = res.previous;
          applyActiveProfile(p);
          saveCurrentProfileData();
        }
        setDockerFeedback(res.message || res.error, !res.success);
      } finally {
        locked.forEach(el => { el.disabled = false; });
      }
      checkDocker();
    });
  }

  const btnUploadLayoutIndex = document.getElementById('btn-upload-layout-index');
  if (btnUploadLayoutIndex) {
    btnUploadLayoutIndex.addEventListener('click', async () => {
      if (window.ghostAppAPI) {
        const fileData = await window.ghostAppAPI.selectFile();
        if (fileData && fileData.content && layoutIndexCodeInput) {
          layoutIndexCodeInput.value = fileData.content;
          saveCurrentProfileData();
        }
      }
    });
  }

  const btnUploadLayoutPost = document.getElementById('btn-upload-layout-post');
  if (btnUploadLayoutPost) {
    btnUploadLayoutPost.addEventListener('click', async () => {
      if (window.ghostAppAPI) {
        const fileData = await window.ghostAppAPI.selectFile();
        if (fileData && fileData.content && layoutPostCodeInput) {
          layoutPostCodeInput.value = fileData.content;
          saveCurrentProfileData();
        }
      }
    });
  }

  const btnSaveProjectLayout = document.getElementById('btn-save-project-layout');
  if (btnSaveProjectLayout) {
    btnSaveProjectLayout.addEventListener('click', () => {
      saveCurrentProfileData();
      renderProjectSelect(true);
    });
  }

  if (btnBrowseFiles) {
    btnBrowseFiles.addEventListener('click', async () => {
      if (window.ghostAppAPI) {
        if (activeFbDeadline && activeFbDeadline > Date.now()) {
          const port = (parseInt(dockerPortInput.value) || 2368) + 10000;
          setDockerFeedback('Reopened active Web File Browser tab.');
          window.ghostAppAPI.openExternal(`http://localhost:${port}`);
          return;
        }
        setDockerFeedback('Launching Web File Browser (15m session)...');
        const res = await window.ghostAppAPI.dockerStartFileBrowser({
          containerName: dockerContainerNameInput.value,
          port: parseInt(dockerPortInput.value) || 2368,
          volumeName: dockerVolumeInput.value
        });
        setDockerFeedback(res.message || res.error, !res.success);
        if (res.success) {
          updateFbTimerUI(true, res.remainingMs || 15 * 60 * 1000, true, res.deadline);
          checkDocker();
        }
      }
    });
  }

  if (btnExtendFb) {
    btnExtendFb.addEventListener('click', async () => {
      if (window.ghostAppAPI) {
        const res = await window.ghostAppAPI.filebrowserExtend(dockerContainerNameInput.value);
        if (!res.success) {
          setDockerFeedback(res.reason || 'Maximum 2-hour session limit reached.', true);
          if (res.reason && res.reason.includes('Maximum 2-hour')) {
            if (btnExtendFb) {
              btnExtendFb.disabled = true;
              btnExtendFb.title = 'Maximum 2-hour session limit reached';
            }
          }
        } else {
          setDockerFeedback('File browser session extended by +15m.');
          updateFbTimerUI(true, res.remainingMs, true, res.deadline);
        }
      }
    });
  }

  if (btnStopFb) {
    btnStopFb.addEventListener('click', async () => {
      if (window.ghostAppAPI) {
        const res = await window.ghostAppAPI.filebrowserStop(dockerContainerNameInput.value);
        setDockerFeedback(res.message || 'File browser stopped.');
        updateFbTimerUI(false, 0, false, null);
        checkDocker();
      }
    });
  }

  const btnStopDocker = document.getElementById('btn-stop-docker');
  if (btnStopDocker) {
    btnStopDocker.addEventListener('click', async () => {
      if (window.ghostAppAPI) {
        setDockerFeedback('Stopping container...');
        const res = await window.ghostAppAPI.dockerStop(dockerContainerNameInput.value);
        setDockerFeedback(res.message || res.error, !res.success);
        checkDocker();
      }
    });
  }

  // Ghost Connection Test
  const btnTestGhost = document.getElementById('btn-test-ghost');
  const connectionStatusBox = document.getElementById('connection-status-box');
  if (btnTestGhost && connectionStatusBox) {
    btnTestGhost.addEventListener('click', async () => {
      saveCurrentProfileData();
      connectionStatusBox.style.display = 'block';
      connectionStatusBox.style.color = '#fff';
      connectionStatusBox.textContent = '⏳ Testing connection to Ghost...';

      if (window.ghostAppAPI) {
        const url = ghostUrlInput ? ghostUrlInput.value : 'http://localhost:2368';
        const key = document.getElementById('ghost-key-input') ? document.getElementById('ghost-key-input').value : '';
        const res = await window.ghostAppAPI.testGhostConnection({ baseUrl: url, apiKey: key });
        if (res.success) {
          connectionStatusBox.style.color = '#34d399';
          connectionStatusBox.textContent = `✅ ${res.message}`;
        } else {
          connectionStatusBox.style.color = '#ef4444';
          connectionStatusBox.textContent = `❌ Connection failed: ${res.message || res.error}`;
        }
      } else {
        connectionStatusBox.style.color = '#ef4444';
        connectionStatusBox.textContent = '❌ Ghost API not available in this environment.';
      }
    });
  }

  // Select Custom Output Directory
  const btnSelectOutputDir = document.getElementById('btn-select-output-dir');
  const customOutputDirInput = document.getElementById('custom-output-dir-input');
  if (btnSelectOutputDir && customOutputDirInput) {
    btnSelectOutputDir.addEventListener('click', async () => {
      if (window.ghostAppAPI && window.ghostAppAPI.selectDirectory) {
        const folderPath = await window.ghostAppAPI.selectDirectory();
        if (folderPath) {
          customOutputDirInput.value = folderPath;
          saveCurrentProfileData();
        }
      }
    });
  }

  // Export Static Site
  const btnRunExport = document.getElementById('btn-run-export');
  const exportResultBox = document.getElementById('export-result-box');
  if (btnRunExport) {
    btnRunExport.addEventListener('click', async () => {
      saveCurrentProfileData();
      exportResultBox.style.display = 'block';
      exportResultBox.style.color = '#fff';
      exportResultBox.textContent = '⏳ Verifying connection to Ghost container...';

      const url = ghostUrlInput.value;
      const key = document.getElementById('ghost-key-input') ? document.getElementById('ghost-key-input').value : '';

      if (window.ghostAppAPI) {
        if (!key) {
          exportResultBox.style.color = '#ff9f1c';
          exportResultBox.innerHTML = '⚠️ <strong>No Content API Key configured.</strong> Exporting a layout preview with made-up sample posts...';
          await new Promise(r => setTimeout(r, 1500));
        } else {
          const testRes = await window.ghostAppAPI.testGhostConnection({ baseUrl: url, apiKey: key });
          if (!testRes.success) {
            exportResultBox.style.color = '#ef4444';
            exportResultBox.textContent = '';

            const titleNode = document.createElement('strong');
            titleNode.textContent = '❌ Export Failed: Cannot connect to Ghost.';
            exportResultBox.appendChild(titleNode);

            exportResultBox.appendChild(document.createElement('br'));

            const reasonSpan = document.createElement('span');
            reasonSpan.style.fontSize = '0.9rem';
            reasonSpan.textContent = `Reason: ${testRes.message || 'Unauthorized or container offline'}.`;
            exportResultBox.appendChild(reasonSpan);

            exportResultBox.appendChild(document.createElement('br'));

            const smallHint = document.createElement('small');
            smallHint.style.color = '#94a3b8';
            smallHint.style.display = 'block';
            smallHint.style.marginTop = '0.5rem';
            const portVal = dockerPortInput.value || 2368;
            smallHint.textContent = `Please verify that your Ghost container is started on port ${portVal} and that your Content API Key is correct.`;
            exportResultBox.appendChild(smallHint);
            return;
          }
        }
      }

      exportResultBox.style.color = '#fff';
      exportResultBox.textContent = '⏳ Connection verified! Fetching Ghost content and exporting static HTML pages...';

      const config = {
        projectName: activeProfileId,
        ghostUrl: url,
        ghostApiKey: key,
        outputDir: document.getElementById('custom-output-dir-input') ? document.getElementById('custom-output-dir-input').value.trim() : '',
        siteTitle: siteTitleInput.value,
        siteUrl: siteUrlInput.value,
        giscusRepo: giscusRepoInput.value,
        customIndexLayoutHtml: layoutIndexCodeInput ? layoutIndexCodeInput.value : '',
        customPostLayoutHtml: layoutPostCodeInput ? layoutPostCodeInput.value : '',
        customLayoutHtml: layoutPostCodeInput ? layoutPostCodeInput.value : '',
        postTemplates: (profiles.find(p => p.id === activeProfileId)?.postTemplates || []),
        enableAffiliateAutoTag: document.getElementById('chk-auto-affiliate').checked,
        affiliateDomains: document.getElementById('affiliate-domains-input').value.split(',').map(d => d.trim()),
        enableFormRedirect: document.getElementById('chk-auto-form-redirect').checked,
        formRedirectUrl: document.getElementById('form-redirect-url-input').value.trim()
      };

      if (window.ghostAppAPI) {
        const res = await window.ghostAppAPI.exportStaticSite(config);
        if (res.success) {
          exportResultBox.style.color = '#34d399';
          exportResultBox.textContent = '';

          const msgNode = document.createTextNode(`✅ ${res.message}`);
          exportResultBox.appendChild(msgNode);

          exportResultBox.appendChild(document.createElement('br'));

          const smallDir = document.createElement('small');
          smallDir.style.color = '#94a3b8';
          smallDir.textContent = `Output Directory: ${res.exportDir}`;
          exportResultBox.appendChild(smallDir);

          window.lastExportDir = res.exportDir;
        } else {
          exportResultBox.style.color = '#ef4444';
          exportResultBox.textContent = `Export error: ${res.error}`;
        }
      }
    });
  }

  // GitHub Pages Deploy
  const btnDeployNow = document.getElementById('btn-deploy-now');
  const deployResultBox = document.getElementById('deploy-result-box');
  if (btnDeployNow) {
    btnDeployNow.addEventListener('click', async () => {
      saveCurrentProfileData();
      deployResultBox.style.display = 'block';
      deployResultBox.textContent = '🚀 Committing static site and pushing to GitHub Pages...';

      const deployOptions = {
        exportDir: window.lastExportDir,
        provider: document.getElementById('deploy-provider-select') ? document.getElementById('deploy-provider-select').value : 'github',
        repoUrl: githubRepoInput.value,
        branch: document.getElementById('github-branch-input').value || 'gh-pages'
      };

      if (!deployOptions.repoUrl) {
        deployResultBox.style.color = '#ef4444';
        deployResultBox.textContent = 'Please enter your GitHub Repository URL first.';
        return;
      }

      if (window.ghostAppAPI) {
        const res = await window.ghostAppAPI.deployGithub(deployOptions);
        if (res.success) {
          deployResultBox.style.color = '#34d399';
          deployResultBox.textContent = `🎉 ${res.message}`;
        } else {
          deployResultBox.style.color = '#ef4444';
          deployResultBox.textContent = `Deployment error: ${res.error}`;
        }
      }
    });
  }

  // Post Templates UI & Event Listeners
  function renderPostTemplatesList(p) {
    const tbody = document.getElementById('post-templates-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';
    if (!p || !p.postTemplates || p.postTemplates.length === 0) {
      tbody.innerHTML = '<tr><td colspan="3" style="padding:1rem; text-align:center; color:var(--text-muted);">No custom templates configured. Using default post.html.</td></tr>';
      return;
    }

    p.postTemplates.forEach((t, idx) => {
      const tr = document.createElement('tr');
      tr.style.borderBottom = '1px solid var(--border-color)';
      
      const tdName = document.createElement('td');
      tdName.style.padding = '0.75rem 1rem';
      tdName.textContent = t.name;
      tr.appendChild(tdName);

      const tdKey = document.createElement('td');
      tdKey.style.padding = '0.75rem 1rem';
      const codeBadge = document.createElement('code');
      codeBadge.className = 'badge';
      codeBadge.textContent = t.key;
      tdKey.appendChild(codeBadge);
      tr.appendChild(tdKey);

      const tdActions = document.createElement('td');
      tdActions.style.padding = '0.75rem 1rem';
      tdActions.style.textAlign = 'right';

      const btnEdit = document.createElement('button');
      btnEdit.className = 'btn btn-outline btn-sm';
      btnEdit.style.fontSize = '0.75rem';
      btnEdit.style.padding = '0.2rem 0.5rem';
      btnEdit.style.marginRight = '0.5rem';
      btnEdit.textContent = '✏️ Edit';
      btnEdit.addEventListener('click', () => openTemplateModal(idx));
      tdActions.appendChild(btnEdit);

      const btnDelete = document.createElement('button');
      btnDelete.className = 'btn btn-danger btn-sm';
      btnDelete.style.fontSize = '0.75rem';
      btnDelete.style.padding = '0.2rem 0.5rem';
      btnDelete.textContent = '🗑️ Delete';
      btnDelete.addEventListener('click', () => handleDeleteTemplate(idx));
      tdActions.appendChild(btnDelete);

      tr.appendChild(tdActions);
      tbody.appendChild(tr);
    });
  }

  function openTemplateModal(index) {
    const modal = document.getElementById('template-modal');
    const modalTitle = document.getElementById('template-modal-title');
    const modalIndex = document.getElementById('template-modal-index');
    const nameInput = document.getElementById('template-name-input');
    const keyInput = document.getElementById('template-key-input');
    const htmlInput = document.getElementById('template-html-input');

    if (!modal) return;
    
    const p = profiles.find(item => item.id === activeProfileId);
    if (!p) return;

    nameInput.style.borderColor = '#334155';
    keyInput.style.borderColor = '#334155';

    if (index >= 0) {
      const t = p.postTemplates[index];
      modalTitle.textContent = '✏️ Edit Custom Template';
      modalIndex.value = index;
      nameInput.value = t.name || '';
      keyInput.value = t.key || '';
      htmlInput.value = t.html || '';
    } else {
      modalTitle.textContent = '➕ Add Custom Template';
      modalIndex.value = '-1';
      nameInput.value = '';
      keyInput.value = '';
      htmlInput.value = '';
    }
    modal.style.display = 'flex';
  }

  function handleDeleteTemplate(index) {
    const p = profiles.find(item => item.id === activeProfileId);
    if (!p || !p.postTemplates) return;
    if (confirm(`Are you sure you want to delete the custom template "${p.postTemplates[index].name}"?`)) {
      p.postTemplates.splice(index, 1);
      saveCurrentProfileData();
      renderPostTemplatesList(p);
    }
  }

  const btnAddPostTemplate = document.getElementById('btn-add-post-template');
  if (btnAddPostTemplate) {
    btnAddPostTemplate.addEventListener('click', () => openTemplateModal(-1));
  }

  const btnCancelTemplateModal = document.getElementById('btn-cancel-template-modal');
  if (btnCancelTemplateModal) {
    btnCancelTemplateModal.addEventListener('click', () => {
      document.getElementById('template-modal').style.display = 'none';
    });
  }

  const btnSaveTemplateModal = document.getElementById('btn-save-template-modal');
  if (btnSaveTemplateModal) {
    btnSaveTemplateModal.addEventListener('click', () => {
      const p = profiles.find(item => item.id === activeProfileId);
      if (!p) return;

      const idxVal = document.getElementById('template-modal-index').value;
      const nameInput = document.getElementById('template-name-input');
      const keyInput = document.getElementById('template-key-input');
      const htmlInput = document.getElementById('template-html-input');

      const name = nameInput.value.trim();
      const key = keyInput.value.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-');
      const html = htmlInput.value;

      if (!name) {
        nameInput.style.borderColor = '#ef4444';
        return;
      }
      if (!key) {
        keyInput.style.borderColor = '#ef4444';
        return;
      }

      if (!p.postTemplates) p.postTemplates = [];

      const index = parseInt(idxVal);
      if (index >= 0) {
        p.postTemplates[index] = { id: p.postTemplates[index].id, name, key, html };
      } else {
        p.postTemplates.push({ id: `tmpl_${Date.now()}`, name, key, html });
      }

      saveCurrentProfileData();
      renderPostTemplatesList(p);
      document.getElementById('template-modal').style.display = 'none';
    });
  }

  // Global Interceptor for External Links in Electron
  document.addEventListener('click', (e) => {
    const link = e.target.closest('a');
    if (link && link.classList.contains('external-link')) {
      e.preventDefault();
      if (window.ghostAppAPI && window.ghostAppAPI.openExternal) {
        window.ghostAppAPI.openExternal(link.href);
      }
    }
  });

  // --- In-App Updates UI Logic ---
  const updateBanner = document.getElementById('update-notification-banner');
  const btnCheckUpdates = document.getElementById('btn-check-updates');
  const chkUpdateStartup = document.getElementById('chk-update-startup');
  const updateStatusMsg = document.getElementById('update-status-msg');

  function setUpdateStatusText(message, isError = false) {
    if (!updateStatusMsg) return;
    updateStatusMsg.textContent = '';
    if (!message) {
      updateStatusMsg.style.display = 'none';
      return;
    }
    updateStatusMsg.style.display = 'block';
    updateStatusMsg.style.color = isError ? '#f87171' : '#94a3b8';
    updateStatusMsg.textContent = message;
  }

  function renderUpdateBanner(state) {
    if (!updateBanner) return;
    updateBanner.textContent = '';

    if (!state || state.hidden) {
      updateBanner.style.display = 'none';
      return;
    }

    updateBanner.style.display = 'flex';

    const textSpan = document.createElement('span');
    textSpan.style.color = '#f8fafc';
    textSpan.style.fontSize = '0.9rem';
    textSpan.style.fontWeight = '500';

    if (state.type === 'available') {
      textSpan.textContent = `Version ${state.version} is available`;
      updateBanner.appendChild(textSpan);

      const btnDownload = document.createElement('button');
      btnDownload.className = 'btn btn-primary btn-sm';
      btnDownload.style.fontSize = '0.8rem';
      btnDownload.style.padding = '0.3rem 0.8rem';
      btnDownload.textContent = 'Download';
      btnDownload.addEventListener('click', async () => {
        btnDownload.disabled = true;
        btnDownload.textContent = 'Starting Download...';
        if (window.ghostAppAPI && window.ghostAppAPI.downloadUpdate) {
          await window.ghostAppAPI.downloadUpdate();
        }
      });
      updateBanner.appendChild(btnDownload);
    } else if (state.type === 'downloading') {
      const pct = state.percent || 0;
      textSpan.textContent = `Downloading update: ${pct}%`;
      updateBanner.appendChild(textSpan);

      const progressBar = document.createElement('div');
      progressBar.style.width = '140px';
      progressBar.style.height = '8px';
      progressBar.style.background = '#334155';
      progressBar.style.borderRadius = '4px';
      progressBar.style.overflow = 'hidden';

      const progressFill = document.createElement('div');
      progressFill.style.width = `${pct}%`;
      progressFill.style.height = '100%';
      progressFill.style.background = '#38bdf8';
      progressFill.style.transition = 'width 0.2s';
      progressBar.appendChild(progressFill);
      updateBanner.appendChild(progressBar);
    } else if (state.type === 'downloaded') {
      textSpan.textContent = `Version ${state.version} ready to install`;
      updateBanner.appendChild(textSpan);

      const btnRestart = document.createElement('button');
      btnRestart.className = 'btn btn-primary btn-sm';
      btnRestart.style.fontSize = '0.8rem';
      btnRestart.style.padding = '0.3rem 0.8rem';
      btnRestart.textContent = 'Restart to install';
      btnRestart.addEventListener('click', () => {
        if (window.ghostAppAPI && window.ghostAppAPI.installUpdate) {
          window.ghostAppAPI.installUpdate();
        }
      });
      updateBanner.appendChild(btnRestart);
    }
  }

  if (btnCheckUpdates) {
    btnCheckUpdates.addEventListener('click', async () => {
      setUpdateStatusText('Checking for updates...');
      if (window.ghostAppAPI && window.ghostAppAPI.checkForUpdates) {
        const res = await window.ghostAppAPI.checkForUpdates();
        if (!res.success) {
          setUpdateStatusText(`Update notice: ${res.error || 'Unable to check for updates.'}`, true);
        }
      }
    });
  }

  if (chkUpdateStartup) {
    if (window.ghostAppAPI && window.ghostAppAPI.getUpdateSettings) {
      window.ghostAppAPI.getUpdateSettings().then((settings) => {
        if (settings && typeof settings.checkUpdatesOnStartup === 'boolean') {
          chkUpdateStartup.checked = settings.checkUpdatesOnStartup;
        }
      });
    }
    chkUpdateStartup.addEventListener('change', async (e) => {
      if (window.ghostAppAPI && window.ghostAppAPI.setUpdateSettings) {
        await window.ghostAppAPI.setUpdateSettings({ checkUpdatesOnStartup: e.target.checked });
      }
    });
  }

  if (window.ghostAppAPI && window.ghostAppAPI.onUpdateStatus) {
    window.ghostAppAPI.onUpdateStatus((data) => {
      if (data.status === 'checking') {
        setUpdateStatusText('Checking for updates...');
      } else if (data.status === 'available') {
        setUpdateStatusText('');
        renderUpdateBanner({ type: 'available', version: data.version });
      } else if (data.status === 'not-available') {
        setUpdateStatusText(`StaticGhost is up to date (v${data.version || 'current'}).`);
        renderUpdateBanner({ hidden: true });
      } else if (data.status === 'downloading') {
        renderUpdateBanner({ type: 'downloading', percent: data.percent });
      } else if (data.status === 'downloaded') {
        renderUpdateBanner({ type: 'downloaded', version: data.version });
      } else if (data.status === 'error') {
        setUpdateStatusText(`Update notice: ${data.message || 'Unable to check for updates.'}`, true);
      } else if (data.status === 'settings' && data.settings && chkUpdateStartup) {
        if (typeof data.settings.checkUpdatesOnStartup === 'boolean') {
          chkUpdateStartup.checked = data.settings.checkUpdatesOnStartup;
        }
      }
    });
  }

  // Initial profile load and version display
  await loadAllProfiles();

  if (window.ghostAppAPI && window.ghostAppAPI.getAppVersion) {
    try {
      const ver = await window.ghostAppAPI.getAppVersion();
      const verBadge = document.getElementById('app-version-badge');
      if (verBadge && ver) verBadge.textContent = `StaticGhost v${ver}`;
    } catch (e) {}
  }
});
