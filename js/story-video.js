document.addEventListener('DOMContentLoaded', () => {
  const videos = Array.from(document.querySelectorAll('video[data-video-src]'));
  if (!videos.length) return;

  const loadVideo = (video) => {
    if (!video.dataset.videoSrc || video.src) return;

    video.src = video.dataset.videoSrc;
    video.removeAttribute('data-video-src');
    video.load();
    video.play?.().catch(() => {});
  };

  const warmUpVideos = () => videos.forEach(loadVideo);

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          loadVideo(entry.target);
          observer.unobserve(entry.target);
        });
      },
      { rootMargin: '1200px 0px' }
    );

    videos.forEach((video) => observer.observe(video));
  } else {
    warmUpVideos();
  }

  window.addEventListener(
    'load',
    () => {
      window.setTimeout(warmUpVideos, 1200);
    },
    { once: true }
  );
});
