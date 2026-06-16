document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const refreshBtn = document.getElementById('refresh-btn');
    const refreshIcon = document.getElementById('refresh-icon');
    const searchInput = document.getElementById('search-input');
    const filterTabs = document.querySelectorAll('.filter-tab');
    const updatesFeed = document.getElementById('updates-feed');
    const loadingState = document.getElementById('loading-state');
    const errorState = document.getElementById('error-state');
    const errorMessage = document.getElementById('error-message');
    const retryBtn = document.getElementById('retry-btn');
    const emptyState = document.getElementById('empty-state');
    const resetFiltersBtn = document.getElementById('reset-filters-btn');
    
    // Stats Elements
    const statFeatures = document.getElementById('stat-features');
    const statChanges = document.getElementById('stat-changes');
    const statDeprecations = document.getElementById('stat-deprecations');

    // Modal Elements
    const tweetModal = document.getElementById('tweet-modal');
    const closeModalBtn = document.getElementById('close-modal-btn');
    const cancelTweetBtn = document.getElementById('cancel-tweet-btn');
    const publishTweetBtn = document.getElementById('publish-tweet-btn');
    const tweetTextarea = document.getElementById('tweet-textarea');
    const charCounter = document.getElementById('char-counter');
    const modalUpdateDate = document.getElementById('modal-update-date');
    const modalUpdateTag = document.getElementById('modal-update-tag');
    const modalUpdateText = document.getElementById('modal-update-text');

    // App State
    let rawNotes = [];
    let parsedUpdates = [];
    let currentFilter = 'all';
    let searchQuery = '';

    // Initialize
    fetchReleaseNotes();

    // Event Listeners
    refreshBtn.addEventListener('click', fetchReleaseNotes);
    retryBtn.addEventListener('click', fetchReleaseNotes);
    resetFiltersBtn.addEventListener('click', resetFilters);
    
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase().trim();
        renderUpdates();
    });

    filterTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            filterTabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            currentFilter = tab.getAttribute('data-type');
            renderUpdates();
        });
    });

    // Close Modal Events
    closeModalBtn.addEventListener('click', hideTweetModal);
    cancelTweetBtn.addEventListener('click', hideTweetModal);
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) hideTweetModal();
    });

    // Character Counter
    tweetTextarea.addEventListener('input', updateCharCount);

    // Publish Tweet
    publishTweetBtn.addEventListener('click', () => {
        const tweetText = tweetTextarea.value;
        const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}`;
        window.open(twitterUrl, '_blank', 'noopener,noreferrer');
        hideTweetModal();
    });

    // Fetch notes from Flask API
    async function fetchReleaseNotes() {
        showLoading(true);
        try {
            const response = await fetch('/api/release-notes');
            const data = await response.json();
            
            if (data.success) {
                rawNotes = data.notes;
                processReleaseNotes(rawNotes);
                updateStats();
                renderUpdates();
                showLoading(false);
            } else {
                showError(data.error || 'Failed to fetch release notes.');
            }
        } catch (error) {
            showError('Network error. Make sure the Flask server is running.');
            console.error('Fetch error:', error);
        }
    }

    // Process and split multi-item day notes into individual cards
    function processReleaseNotes(notes) {
        parsedUpdates = [];
        const parser = new DOMParser();

        notes.forEach(note => {
            const doc = parser.parseFromString(note.content, 'text/html');
            const h3Elements = Array.from(doc.querySelectorAll('h3'));
            
            if (h3Elements.length === 0) {
                // Fallback: entire body is one change
                parsedUpdates.push({
                    id: note.id,
                    date: note.title,
                    link: note.link,
                    type: 'change',
                    htmlContent: note.content,
                    plainText: doc.body.textContent.trim(),
                    rawHtml: note.content
                });
                return;
            }

            h3Elements.forEach((h3, index) => {
                const typeText = h3.textContent.trim().toLowerCase();
                let type = 'change';
                
                if (typeText.includes('feature')) {
                    type = 'feature';
                } else if (typeText.includes('deprecation')) {
                    type = 'deprecation';
                } else if (typeText.includes('resolved') || typeText.includes('fix')) {
                    type = 'resolved';
                }

                // Gather sibling elements until next h3
                let nextSib = h3.nextElementSibling;
                const siblings = [];
                while (nextSib && nextSib.tagName !== 'H3') {
                    siblings.push(nextSib.cloneNode(true));
                    nextSib = nextSib.nextElementSibling;
                }

                const tempDiv = document.createElement('div');
                siblings.forEach(el => tempDiv.appendChild(el));
                
                parsedUpdates.push({
                    id: `${note.id}-${index}`,
                    date: note.title,
                    link: note.link,
                    type: type,
                    htmlContent: tempDiv.innerHTML,
                    plainText: tempDiv.textContent.trim(),
                    rawHtml: h3.outerHTML + tempDiv.innerHTML
                });
            });
        });
    }

    // Calculate and update stats cards
    function updateStats() {
        const features = parsedUpdates.filter(u => u.type === 'feature').length;
        const changes = parsedUpdates.filter(u => u.type === 'change' || u.type === 'resolved').length;
        const deprecations = parsedUpdates.filter(u => u.type === 'deprecation').length;

        statFeatures.textContent = features;
        statChanges.textContent = changes;
        statDeprecations.textContent = deprecations;
    }

    // Render cards to UI
    function renderUpdates() {
        updatesFeed.innerHTML = '';
        
        const filtered = parsedUpdates.filter(update => {
            // Filter by Tab
            if (currentFilter !== 'all') {
                if (currentFilter === 'change' && update.type !== 'change' && update.type !== 'resolved') {
                    return false;
                }
                if (currentFilter !== 'change' && update.type !== currentFilter) {
                    return false;
                }
            }
            
            // Search Query filter
            if (searchQuery) {
                const textMatch = update.plainText.toLowerCase().includes(searchQuery);
                const dateMatch = update.date.toLowerCase().includes(searchQuery);
                const typeMatch = update.type.toLowerCase().includes(searchQuery);
                return textMatch || dateMatch || typeMatch;
            }
            
            return true;
        });

        if (filtered.length === 0) {
            emptyState.classList.remove('hidden');
            updatesFeed.classList.add('hidden');
            return;
        }

        emptyState.classList.add('hidden');
        updatesFeed.classList.remove('hidden');

        filtered.forEach(update => {
            const card = document.createElement('div');
            card.className = `update-card card-${update.type}`;
            
            const displayType = update.type === 'resolved' ? 'resolved' : update.type;
            
            card.innerHTML = `
                <div class="card-header">
                    <div class="card-meta">
                        <span class="badge badge-${displayType}">${displayType}</span>
                        <span class="card-date">${update.date}</span>
                    </div>
                    <div class="card-actions">
                        <button class="btn-icon copy-btn" title="Copy to clipboard">
                            <i class="fa-solid fa-copy"></i>
                        </button>
                        <button class="btn-icon tweet-btn" title="Draft Tweet">
                            <i class="fa-brands fa-x-twitter"></i>
                        </button>
                    </div>
                </div>
                <div class="card-body">
                    ${update.htmlContent}
                </div>
            `;

            // Copy to clipboard listener
            card.querySelector('.copy-btn').addEventListener('click', () => {
                const copyText = `BigQuery Update [${update.date} - ${displayType.toUpperCase()}]:\n${update.plainText}\n\nRead more: ${update.link}`;
                navigator.clipboard.writeText(copyText).then(() => {
                    const icon = card.querySelector('.copy-btn i');
                    icon.className = 'fa-solid fa-check';
                    icon.style.color = 'var(--color-feature)';
                    setTimeout(() => {
                        icon.className = 'fa-solid fa-copy';
                        icon.style.color = '';
                    }, 2000);
                }).catch(err => {
                    console.error('Failed to copy text: ', err);
                });
            });

            // Tweet listener
            card.querySelector('.tweet-btn').addEventListener('click', () => {
                showTweetModal(update);
            });

            updatesFeed.appendChild(card);
        });
    }

    // Modal Control functions
    function showTweetModal(update) {
        modalUpdateDate.textContent = update.date;
        modalUpdateTag.textContent = update.type;
        modalUpdateTag.className = `badge badge-${update.type}`;
        modalUpdateText.textContent = update.plainText;
        
        // Formulate a drafted tweet
        const prefix = `BigQuery ${update.type.toUpperCase()} (${update.date}): `;
        const hashtags = ` #BigQuery #GCP`;
        const link = update.link ? ` ${update.link}` : '';
        
        const fixedLength = prefix.length + hashtags.length + link.length;
        const availableLength = 280 - fixedLength - 4; // buffer
        
        let updateText = update.plainText.replace(/\s+/g, ' ');
        if (updateText.length > availableLength) {
            updateText = updateText.substring(0, availableLength) + '...';
        }
        
        const draft = `${prefix}${updateText}${hashtags}${link}`;
        tweetTextarea.value = draft;
        
        updateCharCount();
        tweetModal.classList.remove('hidden');
    }

    function hideTweetModal() {
        tweetModal.classList.add('hidden');
    }

    function updateCharCount() {
        const len = tweetTextarea.value.length;
        charCounter.textContent = len;
        
        charCounter.className = '';
        if (len >= 260 && len < 280) {
            charCounter.classList.add('warning');
        } else if (len >= 280) {
            charCounter.classList.add('danger');
        }
    }

    // Reset all tabs/search
    function resetFilters() {
        searchInput.value = '';
        searchQuery = '';
        filterTabs.forEach(t => t.classList.remove('active'));
        filterTabs[0].classList.add('active');
        currentFilter = 'all';
        renderUpdates();
    }

    // Loading states
    function showLoading(isLoading) {
        if (isLoading) {
            refreshIcon.classList.add('spin');
            refreshBtn.disabled = true;
            loadingState.classList.remove('hidden');
            errorState.classList.add('hidden');
            updatesFeed.classList.add('hidden');
            emptyState.classList.add('hidden');
        } else {
            refreshIcon.classList.remove('spin');
            refreshBtn.disabled = false;
            loadingState.classList.add('hidden');
        }
    }

    function showError(msg) {
        showLoading(false);
        errorMessage.textContent = msg;
        errorState.classList.remove('hidden');
        updatesFeed.classList.add('hidden');
        emptyState.classList.add('hidden');
    }
});
