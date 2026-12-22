(function () {
  var cfg = window.RELAX_CONFIG || {};

  // ============================================================
  // 0. 深色 / 浅色模式切换（默认跟随系统，手动切换后记忆）
  // ============================================================
  var themeToggle = document.getElementById('relax-theme-toggle');
  if (themeToggle) {
    function currentTheme() {
      return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    }
    function applyTheme(mode, persist) {
      document.documentElement.setAttribute('data-theme', mode);
      if (persist) {
        try { localStorage.setItem('relax_theme', mode); } catch (e) {}
      }
    }
    themeToggle.addEventListener('click', function () {
      applyTheme(currentTheme() === 'dark' ? 'light' : 'dark', true);
    });
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      var onSystemChange = function (ev) {
        try {
          if (!localStorage.getItem('relax_theme')) {
            applyTheme(ev.matches ? 'dark' : 'light', false);
          }
        } catch (e) {}
      };
      if (mq.addEventListener) mq.addEventListener('change', onSystemChange);
      else if (mq.addListener) mq.addListener(onSystemChange);
    }
  }

  // ============================================================
  // 1. 站内搜索（兼容 hexo-generator-search 生成的 search.json）
  // ============================================================
  var searchTrigger = document.getElementById('relax-search-trigger');
  var searchOverlay = document.getElementById('relax-search-overlay');
  var searchInput = document.getElementById('relax-search-input');
  var searchClose = document.getElementById('relax-search-close');
  var searchResults = document.getElementById('relax-search-results');

  if (searchTrigger && searchOverlay && searchInput && searchResults) {
    var searchData = null;
    var loadingPromise = null;
    var activeIndex = -1;

    function escHtml(str) {
      return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
        return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
      });
    }

    function stripHtml(html) {
      return String(html || '')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    }

    function escapeRegExp(s) {
      return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    function highlightText(text, keywords) {
      var safe = escHtml(text);
      if (!keywords.length) return safe;
      var pattern = keywords.map(escapeRegExp).join('|');
      return safe.replace(new RegExp('(' + pattern + ')', 'gi'), '<mark class="search-mark">$1</mark>');
    }

    function loadSearchData(silent) {
      if (searchData) return Promise.resolve(searchData);
      if (loadingPromise) return loadingPromise;
      if (!silent) {
        searchResults.innerHTML = '<div class="search-hint">正在加载索引...</div>';
      }
      loadingPromise = fetch(cfg.searchPath || '/search.json')
        .then(function (res) {
          if (!res.ok) throw new Error('Failed to load search index');
          return res.json();
        })
        .then(function (data) {
          searchData = (Array.isArray(data) ? data : []).map(function (item) {
            var metaTerms = []
              .concat(Array.isArray(item.categories) ? item.categories : [])
              .concat(Array.isArray(item.tags) ? item.tags : [])
              .join(' ');
            var rawContent = item.content || '';
            var cleanContent = rawContent.indexOf('<') !== -1 ? stripHtml(rawContent) : rawContent;
            return {
              title: item.title || '无标题',
              url: item.url || '/',
              meta: metaTerms,
              content: cleanContent
            };
          });
          return searchData;
        })
        .catch(function () {
          loadingPromise = null;
          if (!silent) {
            searchResults.innerHTML = '<div class="search-empty">搜索索引加载失败</div>';
          }
          return null;
        });
      return loadingPromise;
    }

    function renderResults(query) {
      var trimmed = query.trim();
      activeIndex = -1;
      if (!trimmed) {
        searchResults.innerHTML = '<div class="search-hint">输入标题或正文关键词进行搜索</div>';
        return;
      }
      if (!searchData) return;

      var keywords = trimmed.toLowerCase().split(/\s+/).filter(Boolean);
      var matches = [];

      for (var i = 0; i < searchData.length; i++) {
        var item = searchData[i];
        var titleLower = item.title.toLowerCase();
        var metaLower = item.meta.toLowerCase();
        var contentLower = item.content.toLowerCase();
        var matched = true;
        var score = 0;
        var firstPos = -1;

        for (var k = 0; k < keywords.length; k++) {
          var kw = keywords[k];
          var inTitle = titleLower.indexOf(kw);
          var inMeta = metaLower.indexOf(kw);
          var inContent = contentLower.indexOf(kw);
          if (inTitle === -1 && inMeta === -1 && inContent === -1) {
            matched = false;
            break;
          }
          if (inTitle !== -1) score += 10;
          if (inMeta !== -1) score += 5;
          if (inContent !== -1) {
            score += 1;
            if (firstPos === -1 || inContent < firstPos) firstPos = inContent;
          }
        }

        if (matched) {
          var snippet = '';
          if (item.content) {
            var start = firstPos > 30 ? firstPos - 30 : 0;
            var end = Math.min(item.content.length, start + 120);
            snippet = (start > 0 ? '…' : '') + item.content.slice(start, end) + (end < item.content.length ? '…' : '');
          }
          matches.push({ item: item, score: score, snippet: snippet });
        }
      }

      matches.sort(function (a, b) { return b.score - a.score; });
      matches = matches.slice(0, 30);

      if (!matches.length) {
        searchResults.innerHTML = '<div class="search-empty">未找到与 “' + escHtml(trimmed) + '” 相关的文章</div>';
        return;
      }

      var html = '<ul class="search-list">' + matches.map(function (m) {
        return (
          '<li class="search-result-item">' +
            '<a href="' + escHtml(m.item.url) + '">' +
              '<div class="search-result-title">' + highlightText(m.item.title, keywords) + '</div>' +
              (m.snippet ? '<div class="search-result-snippet">' + highlightText(m.snippet, keywords) + '</div>' : '') +
            '</a>' +
          '</li>'
        );
      }).join('') + '</ul>';
      searchResults.innerHTML = html;
    }

    function openSearch() {
      searchOverlay.hidden = false;
      searchOverlay.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
      searchInput.focus();
      loadSearchData(false).then(function (data) {
        if (data) renderResults(searchInput.value);
      });
    }

    function closeSearch() {
      searchOverlay.hidden = true;
      searchOverlay.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
    }

    function moveSelection(delta) {
      var items = searchResults.querySelectorAll('.search-result-item');
      if (!items.length) return;
      if (activeIndex >= 0 && items[activeIndex]) {
        items[activeIndex].classList.remove('is-selected');
      }
      activeIndex = (activeIndex + delta + items.length) % items.length;
      items[activeIndex].classList.add('is-selected');
      items[activeIndex].scrollIntoView({ block: 'nearest' });
    }

    // 悬停或聚焦搜索按钮时静默预加载索引，做到点开即搜
    function prefetchSearch() {
      loadSearchData(true);
    }
    searchTrigger.addEventListener('mouseenter', prefetchSearch, { once: true });
    searchTrigger.addEventListener('focus', prefetchSearch, { once: true });
    searchTrigger.addEventListener('click', openSearch);
    if (searchClose) searchClose.addEventListener('click', closeSearch);
    searchOverlay.addEventListener('click', function (e) {
      if (e.target === searchOverlay) closeSearch();
    });

    searchInput.addEventListener('input', function () {
      if (searchData) {
        renderResults(searchInput.value);
      } else {
        loadSearchData().then(function (data) {
          if (data) renderResults(searchInput.value);
        });
      }
    });

    searchInput.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        moveSelection(1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        moveSelection(-1);
      } else if (e.key === 'Enter') {
        var selected = searchResults.querySelector('.search-result-item.is-selected a');
        if (selected) {
          e.preventDefault();
          location.href = selected.getAttribute('href');
        }
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !searchOverlay.hidden) {
        closeSearch();
        return;
      }
      var isInput = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
      if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') || (!isInput && e.key === '/')) {
        e.preventDefault();
        if (searchOverlay.hidden) openSearch();
        else closeSearch();
      }
    });
  }

  // ============================================================
  // 2. 正文图片：URL 后缀控制（#sm / #full）、按比例智能约束与灯箱放大
  // ============================================================
  var imgCfg = cfg.image || {};
  var imgs = document.querySelectorAll('.prose img:not(.emoji):not(.inline)');

  function applySmartSize(img, wideRatio) {
    if (!img.naturalWidth || !img.naturalHeight) return;
    var ratio = img.naturalWidth / img.naturalHeight;
    img.classList.remove('relax-img-portrait', 'relax-img-box', 'relax-img-wide');
    if (ratio < 1) {
      img.classList.add('relax-img-portrait');
    } else if (ratio >= wideRatio) {
      img.classList.add('relax-img-wide');
    } else {
      img.classList.add('relax-img-box');
    }
  }

  function openLightbox(img) {
    var overlay = document.createElement('div');
    overlay.className = 'lightbox-overlay';
    var clone = document.createElement('img');
    clone.src = img.currentSrc || img.src;
    clone.alt = img.alt || '';
    overlay.appendChild(clone);

    function closeLightbox() {
      overlay.remove();
      document.removeEventListener('keydown', onKey);
    }
    function onKey(ev) {
      if (ev.key === 'Escape') closeLightbox();
    }
    overlay.addEventListener('click', closeLightbox);
    document.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);
  }

  imgs.forEach(function (img) {
    var hasManualSuffix = false;
    if (imgCfg.urlSuffix !== false) {
      var rawSrc = img.getAttribute('src') || '';
      var hashIdx = rawSrc.indexOf('#');
      if (hashIdx !== -1) {
        var suffix = rawSrc.slice(hashIdx + 1).trim().toLowerCase();
        if (suffix === 'sm') {
          img.classList.add('relax-img-sm');
          hasManualSuffix = true;
        } else if (suffix === 'full') {
          img.classList.add('relax-img-full');
          hasManualSuffix = true;
        }
      }
    }

    if (!hasManualSuffix && imgCfg.smartSizing !== false) {
      var wideRatio = Number(imgCfg.wideRatio) || 1.6;
      if (img.complete && img.naturalWidth > 0) {
        applySmartSize(img, wideRatio);
      } else {
        img.addEventListener('load', function () {
          applySmartSize(img, wideRatio);
        }, { once: true });
      }
    }

    if (imgCfg.zoom !== false && !img.closest('a')) {
      img.classList.add('relax-zoomable');
      img.addEventListener('click', function () {
        openLightbox(img);
      });
    }
  });

  // 评论区动态图片点击放大（事件委托，兼容异步加载的评论与预览）
  if (imgCfg.zoom !== false) {
    document.addEventListener('click', function (e) {
      var target = e.target;
      if (!target || target.tagName !== 'IMG') return;
      if (!target.closest('.cfc-content')) return;
      if (target.closest('a')) return;
      openLightbox(target);
    });
  }

  // ============================================================
  // 3. 代码块一键复制
  // ============================================================
  if (cfg.codeCopy !== false) {
    var blocks = document.querySelectorAll('.prose figure.highlight, .prose > pre');
    blocks.forEach(function (block) {
      var codeEl = block.querySelector('td.code pre') || block.querySelector('code') || block;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'code-copy-btn';
      btn.textContent = '复制';
      btn.addEventListener('click', function () {
        var text = codeEl.innerText || codeEl.textContent || '';
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done, fallback);
        } else {
          fallback();
        }
        function fallback() {
          var ta = document.createElement('textarea');
          ta.value = text;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          try { document.execCommand('copy'); } catch (e) {}
          ta.remove();
          done();
        }
        function done() {
          btn.textContent = '已复制';
          btn.classList.add('is-copied');
          setTimeout(function () {
            btn.textContent = '复制';
            btn.classList.remove('is-copied');
          }, 1500);
        }
      });
      block.appendChild(btn);
    });
  }

  // ============================================================
  // 4. 宽屏目录（TOC）滚动高亮
  // ============================================================
  var tocLinks = Array.prototype.slice.call(document.querySelectorAll('.post-toc a[href^="#"]'));
  if (tocLinks.length) {
    var headings = tocLinks.map(function (a) {
      var id = decodeURIComponent(a.getAttribute('href').slice(1));
      return { link: a, el: document.getElementById(id) };
    }).filter(function (h) { return Boolean(h.el); });

    if (headings.length) {
      var ticking = false;
      function updateToc() {
        ticking = false;
        var current = headings[0];
        for (var i = 0; i < headings.length; i++) {
          if (headings[i].el.getBoundingClientRect().top <= 100) {
            current = headings[i];
          } else {
            break;
          }
        }
        headings.forEach(function (h) {
          h.link.classList.toggle('is-active', h === current);
        });
      }
      window.addEventListener('scroll', function () {
        if (!ticking) {
          ticking = true;
          requestAnimationFrame(updateToc);
        }
      }, { passive: true });
      updateToc();
    }
  }
})();
