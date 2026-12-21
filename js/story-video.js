document.addEventListener('DOMContentLoaded', () => {
  const videos = document.querySelectorAll('video[data-video-src]');
  if (!videos.length) return;

  const manualPlayback = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    || navigator.connection?.saveData;
  const loadVideo = (video) => {
    if (video.hasAttribute('src')) return;
    const useMobile = window.matchMedia('(max-width: 700px)').matches || navigator.connection?.saveData;
    if (video.dataset.videoPoster) video.poster = video.dataset.videoPoster;
    video.muted = true;
    video.controls = Boolean(manualPlayback);
    video.preload = manualPlayback ? 'none' : 'metadata';
    video.src = (useMobile && video.dataset.videoSrcMobile) || video.dataset.videoSrc;
    video.load();
  };
  const updatePlayback = (video, visible) => {
    if (visible) {
      loadVideo(video);
      if (!manualPlayback) video.play().catch((error) => {
        if (error.name === 'NotAllowedError') video.controls = true;
      });
    } else if (!manualPlayback) {
      video.pause();
    }
  };

  if (!('IntersectionObserver' in window)) {
    videos.forEach((video) => updatePlayback(video, true));
    return;
  }

  // Prepare the video near the viewport, and only play while it is visible.
  const preloadObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      loadVideo(entry.target);
      observer.unobserve(entry.target);
    });
  }, { rootMargin: '300px 0px' });
  const playbackObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => updatePlayback(entry.target, entry.isIntersecting));
  }, { threshold: 0.1 });
  videos.forEach((video) => {
    preloadObserver.observe(video);
    playbackObserver.observe(video);
  });
});
