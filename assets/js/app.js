(function () {
  'use strict';

  var md = window.MarkdownEngine;
  var TAB_IDS = ['about', 'skills', 'blog', 'projects', 'contact'];
  var TAB_TITLES = {
    about: 'About',
    skills: 'Skills',
    blog: 'Blog',
    projects: 'Projects',
    contact: 'Contact'
  };

  var state = {
    posts: [],
    postsLoaded: false,
    postsError: '',
    activeTag: 'all',
    searchQuery: ''
  };

  var dom = {};

  function cacheDom() {
    dom.navToggle = document.getElementById('nav-toggle');
    dom.siteNav = document.getElementById('site-nav');
    dom.navLinks = Array.prototype.slice.call(document.querySelectorAll('.nav-link'));
    dom.views = Array.prototype.slice.call(document.querySelectorAll('.view'));
    dom.latestPosts = document.getElementById('latest-posts');
    dom.blogStatus = document.getElementById('blog-status');
    dom.tagFilters = document.getElementById('tag-filters');
    dom.postList = document.getElementById('post-list');
    dom.searchInput = document.getElementById('blog-search');
    dom.postHeader = document.getElementById('post-header');
    dom.postContent = document.getElementById('post-content');
  }

  function parseRoute() {
    var raw = window.location.hash.replace(/^#/, '').trim();
    if (!raw) {
      return { view: 'about', slug: null };
    }
    if (raw.startsWith('post/')) {
      var slug = decodeURIComponent(raw.slice(5)).trim();
      if (slug) {
        return { view: 'post', slug: slug };
      }
    }
    var lower = raw.toLowerCase();
    if (TAB_IDS.indexOf(lower) !== -1) {
      return { view: lower, slug: null };
    }
    return { view: 'about', slug: null };
  }

  function setActiveNav(activeTab) {
    dom.navLinks.forEach(function (link) {
      var tab = link.getAttribute('data-tab');
      var isCurrent = tab === activeTab;
      link.classList.toggle('is-active', isCurrent);
      if (isCurrent) {
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  }

  function closeMobileNav() {
    if (!dom.siteNav || !dom.navToggle) return;
    dom.siteNav.classList.remove('is-open');
    dom.navToggle.setAttribute('aria-expanded', 'false');
  }

  function renderPostCardHtml(post) {
    var statusBadge = post.meta.status
      ? '<span class="badge badge-warn">' + md.escapeHtml(post.meta.status) + '</span>'
      : '';

    var tagsHtml = post.meta.tags
      .map(function (t) {
        return '<span class="tag">#' + md.escapeHtml(t) + '</span>';
      })
      .join('');

    return (
      '<a class="post-item" href="#post/' + encodeURIComponent(post.slug) + '">' +
        '<div class="post-meta">' +
          '<span>' + md.escapeHtml(post.meta.date || 'Undated') + '</span>' +
          '<span>&middot;</span>' +
          '<span>' + md.escapeHtml(post.readingTime) + '</span>' +
          statusBadge +
        '</div>' +
        '<h3 class="post-item-title">' + md.escapeHtml(post.meta.title) + '</h3>' +
        (post.meta.summary
          ? '<p class="post-item-summary">' + md.escapeHtml(post.meta.summary) + '</p>'
          : '') +
        (tagsHtml ? '<div class="tag-row">' + tagsHtml + '</div>' : '') +
      '</a>'
    );
  }

  function renderLatestPosts() {
    if (!dom.latestPosts) return;
    if (state.postsError) {
      dom.latestPosts.innerHTML =
        '<div class="status-box">' + state.postsError + '</div>';
      return;
    }
    if (!state.posts.length) {
      dom.latestPosts.innerHTML =
        '<div class="status-box">No writeups published yet. Add Markdown files to <code>posts/</code>.</div>';
      return;
    }
    dom.latestPosts.innerHTML = state.posts.slice(0, 3).map(renderPostCardHtml).join('');
  }

  function renderTagFilters() {
    if (!dom.tagFilters) return;
    var tagSet = new Set();
    state.posts.forEach(function (post) {
      post.meta.tags.forEach(function (t) {
        tagSet.add(t);
      });
    });

    var tags = ['all'].concat(Array.from(tagSet).sort());
    dom.tagFilters.innerHTML = tags
      .map(function (tag) {
        var active = state.activeTag === tag ? ' is-active' : '';
        var label = tag === 'all' ? 'All' : '#' + tag;
        return (
          '<button type="button" class="filter-btn' + active + '" data-tag="' + md.escapeHtml(tag) + '">' +
            md.escapeHtml(label) +
          '</button>'
        );
      })
      .join('');
  }

  function renderBlogList() {
    if (!dom.postList || !dom.blogStatus) return;

    if (state.postsError) {
      dom.blogStatus.hidden = false;
      dom.blogStatus.innerHTML = state.postsError;
      dom.postList.innerHTML = '';
      return;
    }

    dom.blogStatus.hidden = true;
    dom.blogStatus.innerHTML = '';

    var q = state.searchQuery.trim().toLowerCase();
    var filtered = state.posts.filter(function (post) {
      var tagOk =
        state.activeTag === 'all' ||
        post.meta.tags.indexOf(state.activeTag) !== -1;

      if (!tagOk) return false;
      if (!q) return true;

      var haystack = [
        post.meta.title,
        post.meta.summary,
        post.meta.tags.join(' '),
        post.body
      ]
        .join(' ')
        .toLowerCase();
      return haystack.indexOf(q) !== -1;
    });

    if (!filtered.length) {
      dom.postList.innerHTML =
        '<div class="status-box">No posts match the current filter.</div>';
      return;
    }

    dom.postList.innerHTML = filtered.map(renderPostCardHtml).join('');
  }

  function renderPostReader(slug) {
    if (!dom.postHeader || !dom.postContent) return;

    if (state.postsError) {
      dom.postHeader.innerHTML = '<h1 class="article-title">Unable to load post</h1>';
      dom.postContent.innerHTML = '<div class="status-box">' + state.postsError + '</div>';
      document.title = 'Post Error — Sagadat Seitzhan';
      return;
    }

    var post = state.posts.find(function (p) {
      return p.slug === slug;
    });

    if (!post) {
      dom.postHeader.innerHTML =
        '<p class="eyebrow">404 / NOT FOUND</p>' +
        '<h1 class="article-title">Writeup not found</h1>';
      dom.postContent.innerHTML =
        '<p>No Markdown post matched <code>' + md.escapeHtml(slug) + '</code>. ' +
        '<a href="#blog">Return to Blog</a>.</p>';
      document.title = 'Not Found — Sagadat Seitzhan';
      return;
    }

    var statusBadge = post.meta.status
      ? '<span class="badge badge-warn">' + md.escapeHtml(post.meta.status) + '</span>'
      : '';

    var tagsHtml = post.meta.tags
      .map(function (t) {
        return '<span class="tag">#' + md.escapeHtml(t) + '</span>';
      })
      .join('');

    dom.postHeader.innerHTML =
      '<div class="post-meta">' +
        '<span>' + md.escapeHtml(post.meta.date || 'Undated') + '</span>' +
        '<span>&middot;</span>' +
        '<span>' + md.escapeHtml(post.readingTime) + '</span>' +
        statusBadge +
      '</div>' +
      '<h1 class="article-title">' + md.escapeHtml(post.meta.title) + '</h1>' +
      (tagsHtml ? '<div class="tag-row">' + tagsHtml + '</div>' : '');

    dom.postContent.innerHTML = md.renderMarkdown(post.body);
    document.title = post.meta.title + ' — Sagadat Seitzhan';
  }

  function activateView(route) {
    dom.views.forEach(function (section) {
      var id = section.getAttribute('data-view');
      var active = id === route.view;
      section.classList.toggle('is-active', active);
      section.hidden = !active;
    });

    var navTarget = route.view === 'post' ? 'blog' : route.view;
    setActiveNav(navTarget);
    closeMobileNav();

    if (route.view === 'post') {
      renderPostReader(route.slug);
    } else {
      var label = TAB_TITLES[route.view] || 'About';
      document.title = 'Sagadat Seitzhan — ' + label;
    }

    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  async function loadPosts() {
    try {
      var indexResp = await fetch('posts/index.json', { cache: 'no-cache' });
      if (!indexResp.ok) {
        throw new Error('HTTP ' + indexResp.status + ' loading posts/index.json');
      }
      var files = await indexResp.json();
      if (!Array.isArray(files)) {
        throw new Error('posts/index.json must be a JSON array of filenames');
      }

      var loaded = await Promise.all(
        files.map(async function (filename) {
          var cleanName = String(filename || '').trim();
          if (!cleanName) return null;
          var resp = await fetch('posts/' + cleanName, { cache: 'no-cache' });
          if (!resp.ok) return null;
          var raw = await resp.text();
          var parsed = md.parseFrontmatter(raw);
          return {
            slug: cleanName.replace(/\.md$/i, ''),
            filename: cleanName,
            meta: parsed.meta,
            body: parsed.body,
            readingTime: md.estimateReadingTime(parsed.body)
          };
        })
      );

      state.posts = loaded
        .filter(Boolean)
        .sort(function (a, b) {
          return String(b.meta.date || '').localeCompare(String(a.meta.date || ''));
        });
      state.postsLoaded = true;
      state.postsError = '';
    } catch (err) {
      state.postsLoaded = true;
      if (window.location.protocol === 'file:') {
        state.postsError =
          'Browser security blocks <code>fetch()</code> over <code>file://</code>. ' +
          'Run <code>python3 -m http.server 8000</code> in this repo to preview posts locally (works automatically on GitHub Pages).';
      } else {
        state.postsError =
          'Could not load posts from <code>posts/index.json</code> (' +
          md.escapeHtml(err && err.message ? err.message : 'unknown error') +
          ').';
      }
    }

    renderLatestPosts();
    renderTagFilters();
    renderBlogList();

    var current = parseRoute();
    if (current.view === 'post') {
      renderPostReader(current.slug);
    }
  }

  function copyWithFeedback(button, text) {
    if (!navigator.clipboard || !navigator.clipboard.writeText) {
      return;
    }
    navigator.clipboard.writeText(text).then(function () {
      var original = button.textContent;
      button.textContent = 'Copied';
      button.classList.add('is-copied');
      window.setTimeout(function () {
        button.textContent = original;
        button.classList.remove('is-copied');
      }, 1400);
    });
  }

  function bindEvents() {
    window.addEventListener('hashchange', function () {
      activateView(parseRoute());
    });

    if (dom.navToggle && dom.siteNav) {
      dom.navToggle.addEventListener('click', function () {
        var open = dom.siteNav.classList.toggle('is-open');
        dom.navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    }

    if (dom.tagFilters) {
      dom.tagFilters.addEventListener('click', function (e) {
        var btn = e.target.closest('button[data-tag]');
        if (!btn) return;
        state.activeTag = btn.getAttribute('data-tag') || 'all';
        renderTagFilters();
        renderBlogList();
      });
    }

    if (dom.searchInput) {
      dom.searchInput.addEventListener('input', function (e) {
        state.searchQuery = e.target.value || '';
        renderBlogList();
      });
    }

    document.addEventListener('keydown', function (e) {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      var activeTag = document.activeElement && document.activeElement.tagName;
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;
      var route = parseRoute();
      if (route.view === 'blog' && dom.searchInput) {
        e.preventDefault();
        dom.searchInput.focus();
      }
    });

    document.addEventListener('click', function (e) {
      var codeBtn = e.target.closest('[data-copy-code]');
      if (codeBtn) {
        var block = codeBtn.closest('.code-block');
        var codeEl = block && block.querySelector('pre code');
        if (codeEl) {
          copyWithFeedback(codeBtn, codeEl.textContent || '');
        }
        return;
      }

      var textBtn = e.target.closest('[data-copy-text]');
      if (textBtn) {
        var val = textBtn.getAttribute('data-copy-text') || '';
        copyWithFeedback(textBtn, val);
      }
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    cacheDom();
    bindEvents();
    activateView(parseRoute());
    loadPosts();
  });
})();
