(function () {
  "use strict";

  const config = window.BIRTHDAY_CONFIG;
  if (!config) {
    throw new Error("BIRTHDAY_CONFIG tidak ditemukan. Pastikan config.js dimuat sebelum script.js.");
  }

  const screens = Array.from(document.querySelectorAll("[data-screen]"));
  const musicToggle = document.querySelector(".music-toggle");
  const audio = document.querySelector(".birthday-audio");
  const musicMessage = document.querySelector(".music-message");
  const loadingMeter = document.querySelector(".loading-meter");
  const loadingMeterFill = document.querySelector(".loading-meter-fill");
  const loadingPercent = document.querySelector(".loading-percent");
  const enterButton = document.querySelector(".loading-enter");
  const heroPhoto = document.querySelector(".hero-photo");
  const heroImage = document.querySelector(".hero-image");
  const confettiLayer = document.querySelector(".confetti-layer");
  const heartRainLayer = document.querySelector(".heart-rain-layer");
  const memoryScroller = document.querySelector(".memory-scroller");
  const mapStoriesContainer = document.querySelector(".map-stories");
  const galleryGroupsContainer = document.querySelector(".gallery-groups");
  const heartCollage = document.querySelector(".heart-collage");
  const letterParagraphs = document.querySelector(".letter-paragraphs");
  const photoDialog = document.querySelector(".photo-dialog");
  const photoDialogImage = document.querySelector(".photo-dialog-image");
  const couponGrid = document.querySelector(".coupon-grid");
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  let hasEntered = false;
  let candleBlown = false;
  let envelopeOpened = false;
  let currentCard = 0;
  let swipeStartX = null;
  let loadingProgress = 0;
  let daysAnimated = false;
  let mapInitialized = false;
  let galleryInitialized = false;
  let letterInitialized = false;
  let questionAnswered = false;
  let couponsInitialized = false;
  let lastNoMoveAt = 0;
  let mapObserver = null;
  let letterObserver = null;
  const selectedCoupons = new Set();

  function getCopy(path) {
    return path.split(".").reduce(function (value, key) {
      return value && value[key];
    }, config.copy);
  }

  document.querySelectorAll("[data-copy]").forEach(function (element) {
    const text = getCopy(element.dataset.copy);
    if (typeof text !== "string") {
      throw new Error("Teks konfigurasi tidak ditemukan: " + element.dataset.copy);
    }
    element.textContent = text;
  });

  document.title = config.pageTitle;
  const description = document.querySelector('meta[name="description"]');
  if (description) {
    description.content = config.description;
  }

  loadingMeter.setAttribute("aria-label", config.accessibility.loadingProgress);
  musicToggle.setAttribute("aria-label", config.accessibility.musicNotStarted);
  musicToggle.title = config.accessibility.musicNotStarted;
  musicToggle.querySelector(".sr-only").textContent = config.accessibility.musicNotStarted;
  document.querySelector(".flame-button").setAttribute("aria-label", config.accessibility.blowOutCandle);
  document.querySelector(".envelope").setAttribute("aria-label", config.accessibility.openEnvelope);
  heroImage.alt = config.accessibility.missingPhoto;
  document.querySelector(".hero-fallback-text").textContent = config.accessibility.missingPhoto;
  document.querySelector(".birthday-date").textContent = config.birthdayDate;
  document.querySelector(".home-title").textContent = config.copy.home.greeting.replace("{name}", config.birthdayPerson);
  memoryScroller.setAttribute("aria-label", config.accessibility.map);
  document.querySelector(".photo-dialog-close .sr-only").textContent = config.accessibility.closePhoto;
  document.querySelector(".photo-dialog-close").setAttribute("aria-label", config.accessibility.closePhoto);
  document.querySelector(".answer-no").setAttribute("aria-label", config.copy.quiz.no);
  document.querySelector(".birthday-finale-title").textContent = config.copy.coupons.birthday
    .replace("{name}", config.birthdayPerson);
  document.querySelector(".birthday-wish").textContent = config.copy.coupons.wish;
  document.querySelector(".birthday-closing").textContent = config.copy.coupons.closing;

  audio.src = config.music;
  audio.loop = true;

  function setScreen(name) {
    screens.forEach(function (screen) {
      const isActive = screen.dataset.screen === name;
      screen.hidden = !isActive;
      screen.classList.toggle("is-active", isActive);
    });
    window.scrollTo(0, 0);
    if (name === "home") {
      burstConfetti(40);
    }
    if (name === "days") {
      animateDaysTogether();
    }
    if (name === "map") {
      window.requestAnimationFrame(function () {
        memoryScroller.scrollTop = memoryScroller.scrollHeight;
      });
    }
    if (name === "letter") {
      initializeLetter();
      revealLetterParagraphs();
    }
    if (name === "quiz") {
      window.requestAnimationFrame(moveNoAnswer);
    }
    if (name === "coupons") {
      initializeCoupons();
    }
  }

  function setLoadingProgress(value) {
    loadingProgress = Math.max(loadingProgress, Math.min(100, Math.round(value)));
    loadingMeterFill.style.width = loadingProgress + "%";
    loadingMeter.setAttribute("aria-valuenow", String(loadingProgress));
    loadingPercent.textContent = loadingProgress + "%";
  }

  function loadHeroPhoto() {
    setLoadingProgress(12);
    const image = new Image();
    const minimumLoadingTime = new Promise(function (resolve) {
      window.setTimeout(resolve, 450);
    });
    const imageResult = new Promise(function (resolve) {
      image.onload = function () {
        heroImage.src = config.photos.home;
        heroPhoto.classList.add("has-image");
        resolve();
      };
      image.onerror = resolve;
      image.src = config.photos.home;
    });

    Promise.all([imageResult, minimumLoadingTime]).then(function () {
      setLoadingProgress(100);
      enterButton.hidden = false;
      enterButton.focus({ preventScroll: true });
    });
  }

  function setMusicState(isPlaying) {
    const label = isPlaying ? config.accessibility.musicPlaying : config.accessibility.musicPaused;
    musicToggle.classList.toggle("is-playing", isPlaying);
    musicToggle.setAttribute("aria-label", label);
    musicToggle.title = label;
    musicToggle.querySelector(".music-icon").textContent = isPlaying ? "Ⅱ" : "♫";
    musicToggle.querySelector(".sr-only").textContent = label;
  }

  function showMusicError() {
    musicMessage.textContent = config.copy.musicUnavailable;
    setMusicState(false);
    musicToggle.setAttribute("aria-label", config.accessibility.musicError);
    musicToggle.title = config.accessibility.musicError;
  }

  function playMusic() {
    musicMessage.textContent = "";
    const playRequest = audio.play();
    if (playRequest && typeof playRequest.then === "function") {
      playRequest.then(function () {
        setMusicState(true);
      }).catch(function (error) {
        if (error.name === "NotAllowedError") {
          setMusicState(false);
          return;
        }
        showMusicError();
      });
    } else {
      setMusicState(true);
    }
  }

  function burstConfetti(count) {
    if (prefersReducedMotion.matches) {
      return;
    }
    const colors = ["#FFC857", "#FFD6DE", "#B83264", "#FFF8F3"];
    for (let index = 0; index < count; index += 1) {
      const piece = document.createElement("span");
      piece.className = "confetti-piece";
      piece.style.left = Math.random() * 100 + "%";
      piece.style.backgroundColor = colors[index % colors.length];
      piece.style.setProperty("--fall-time", 1.7 + Math.random() * 1.2 + "s");
      piece.style.setProperty("--fall-delay", Math.random() * 450 + "ms");
      piece.style.setProperty("--drift", Math.round((Math.random() - 0.5) * 150) + "px");
      piece.style.setProperty("--tilt", Math.round(Math.random() * 90) + "deg");
      confettiLayer.appendChild(piece);
      window.setTimeout(function () {
        piece.remove();
      }, 3400);
    }
  }

  function burstHearts(count) {
    if (prefersReducedMotion.matches) {
      return;
    }
    for (let index = 0; index < count; index += 1) {
      const heart = document.createElement("span");
      heart.className = "heart-drop";
      heart.textContent = "♥";
      heart.style.left = Math.random() * 100 + "%";
      heart.style.setProperty("--fall-time", 2.5 + Math.random() * 2 + "s");
      heart.style.setProperty("--fall-delay", Math.random() * 900 + "ms");
      heart.style.setProperty("--drift", Math.round((Math.random() - 0.5) * 120) + "px");
      heartRainLayer.appendChild(heart);
      window.setTimeout(function () {
        heart.remove();
      }, 5200);
    }
  }

  function moveNoAnswer(event) {
    if (questionAnswered) {
      return;
    }
    if (event && (event.type === "pointerdown" || event.type === "click")) {
      event.preventDefault();
    }

    const now = performance.now();
    if (now - lastNoMoveAt < 350) {
      return;
    }
    lastNoMoveAt = now;

    const zone = document.querySelector(".no-zone");
    const button = document.querySelector(".answer-no");
    const maxLeft = Math.max(0, zone.clientWidth - button.offsetWidth);
    const maxTop = Math.max(0, zone.clientHeight - button.offsetHeight);
    button.style.left = Math.round(Math.random() * maxLeft) + "px";
    button.style.top = Math.round(Math.random() * maxTop) + "px";
  }

  function drawScratchCoating(canvas, context) {
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) {
      return;
    }
    const scale = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = Math.round(bounds.width * scale);
    canvas.height = Math.round(bounds.height * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.globalCompositeOperation = "source-over";

    const coating = context.createLinearGradient(0, 0, bounds.width, bounds.height);
    coating.addColorStop(0, "#d7bfab");
    coating.addColorStop(0.48, "#f4e4d4");
    coating.addColorStop(1, "#c5aa94");
    context.fillStyle = coating;
    context.fillRect(0, 0, bounds.width, bounds.height);
    context.strokeStyle = "rgba(255, 255, 255, 0.33)";
    context.lineWidth = 1;
    for (let x = 8; x < bounds.width; x += 18) {
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x + 24, bounds.height);
      context.stroke();
    }
    context.fillStyle = "rgba(103, 76, 57, 0.12)";
    for (let y = 12; y < bounds.height; y += 20) {
      for (let x = 12; x < bounds.width; x += 26) {
        context.beginPath();
        context.arc(x, y, 1.2, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  function initializeCoupons() {
    if (couponsInitialized) {
      return;
    }
    if (!Array.isArray(config.coupons) || config.coupons.length !== 4) {
      throw new Error("config.js harus menyediakan empat kupon hadiah.");
    }
    couponsInitialized = true;
    couponGrid.replaceChildren();

    config.coupons.forEach(function (title, index) {
      const coupon = document.createElement("article");
      coupon.className = "coupon-card";
      coupon.id = "coupon-" + (index + 1);

      const details = document.createElement("div");
      details.className = "coupon-details";
      details.setAttribute("aria-hidden", "true");

      const number = document.createElement("span");
      number.className = "coupon-number";
      number.setAttribute("aria-hidden", "true");
      number.textContent = String(index + 1).padStart(2, "0");

      const heading = document.createElement("h2");
      heading.className = "coupon-title";
      heading.textContent = title;

      const choose = document.createElement("button");
      choose.className = "coupon-choice";
      choose.type = "button";
      choose.disabled = true;
      choose.setAttribute("aria-pressed", "false");
      choose.setAttribute("aria-label", config.accessibility.chooseCoupon.replace("{title}", title));
      choose.textContent = config.copy.coupons.choose;

      const status = document.createElement("p");
      status.className = "coupon-status";
      status.setAttribute("role", "status");

      details.append(number, heading, choose, status);

      const canvas = document.createElement("canvas");
      canvas.className = "scratch-canvas";
      canvas.setAttribute("role", "button");
      canvas.setAttribute("tabindex", "0");
      canvas.setAttribute("aria-pressed", "false");
      canvas.setAttribute("aria-label", config.copy.coupons.scratch.replace("{title}", title));

      const scratchHint = document.createElement("span");
      scratchHint.className = "scratch-hint";
      scratchHint.setAttribute("aria-hidden", "true");
      scratchHint.textContent = config.copy.coupons.scratchHint;

      coupon.append(details, canvas, scratchHint);
      couponGrid.appendChild(coupon);

      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) {
        throw new Error("Browser ini tidak mendukung kanvas untuk membuka kupon.");
      }
      window.requestAnimationFrame(function () {
        drawScratchCoating(canvas, context);
      });

      let isScratching = false;
      let previousPoint = null;
      function eraseAt(point) {
        context.globalCompositeOperation = "destination-out";
        context.strokeStyle = "rgba(0, 0, 0, 1)";
        context.fillStyle = "rgba(0, 0, 0, 1)";
        context.lineWidth = 46;
        context.lineCap = "round";
        context.lineJoin = "round";
        if (previousPoint) {
          context.beginPath();
          context.moveTo(previousPoint.x, previousPoint.y);
          context.lineTo(point.x, point.y);
          context.stroke();
        } else {
          context.beginPath();
          context.arc(point.x, point.y, 23, 0, Math.PI * 2);
          context.fill();
        }
        context.globalCompositeOperation = "source-over";
        previousPoint = point;
      }

      function revealCoupon(shouldFocus) {
        if (coupon.classList.contains("is-revealed")) {
          return;
        }
        coupon.classList.add("is-revealed");
        details.setAttribute("aria-hidden", "false");
        canvas.setAttribute("aria-pressed", "true");
        canvas.setAttribute("aria-hidden", "true");
        canvas.tabIndex = -1;
        choose.disabled = false;
        status.textContent = "";
        if (shouldFocus) {
          choose.focus({ preventScroll: true });
        }
      }

      function getScratchedRatio() {
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
        const step = 8;
        let samples = 0;
        let transparent = 0;
        for (let y = 0; y < canvas.height; y += step) {
          for (let x = 0; x < canvas.width; x += step) {
            samples += 1;
            if (pixels[(y * canvas.width + x) * 4 + 3] < 96) {
              transparent += 1;
            }
          }
        }
        return transparent / samples;
      }

      canvas.addEventListener("pointerdown", function (event) {
        if (coupon.classList.contains("is-revealed")) {
          return;
        }
        event.preventDefault();
        isScratching = true;
        canvas.setPointerCapture(event.pointerId);
        const bounds = canvas.getBoundingClientRect();
        previousPoint = null;
        eraseAt({ x: event.clientX - bounds.left, y: event.clientY - bounds.top });
      });
      canvas.addEventListener("pointermove", function (event) {
        if (!isScratching) {
          return;
        }
        event.preventDefault();
        const bounds = canvas.getBoundingClientRect();
        eraseAt({ x: event.clientX - bounds.left, y: event.clientY - bounds.top });
      });
      canvas.addEventListener("pointerup", function () {
        if (!isScratching) {
          return;
        }
        isScratching = false;
        previousPoint = null;
        if (getScratchedRatio() >= 0.28) {
          revealCoupon(false);
        }
      });
      canvas.addEventListener("pointercancel", function () {
        isScratching = false;
        previousPoint = null;
      });
      canvas.addEventListener("keydown", function (event) {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          revealCoupon(true);
        }
      });

      if (typeof ResizeObserver === "function") {
        const resizeObserver = new ResizeObserver(function () {
          if (!coupon.classList.contains("is-revealed")) {
            drawScratchCoating(canvas, context);
          }
        });
        resizeObserver.observe(coupon);
      }

      choose.addEventListener("click", function () {
        const isSelected = selectedCoupons.has(index);
        if (isSelected) {
          selectedCoupons.delete(index);
        } else {
          selectedCoupons.add(index);
        }
        const selected = !isSelected;
        coupon.classList.toggle("is-selected", selected);
        choose.setAttribute("aria-pressed", String(selected));
        choose.setAttribute("aria-label", (selected
          ? config.accessibility.unselectCoupon
          : config.accessibility.chooseCoupon).replace("{title}", title));
        choose.textContent = selected ? config.copy.coupons.selected : config.copy.coupons.choose;
        status.textContent = selected
          ? config.copy.coupons.selectedMessage
          : config.copy.coupons.unselectedMessage;
      });
    });
  }

  function renderCard(index) {
    const cardText = config.cards[index];
    if (!Array.isArray(cardText) || cardText.length !== 2 || !cardText.every(function (line) {
      return typeof line === "string" && line.trim().length > 0;
    })) {
      throw new Error("Setiap kartu di config.js harus berisi tepat dua kalimat.");
    }

    currentCard = index;
    const card = document.querySelector(".greeting-card");
    const cardLines = document.querySelector(".card-lines");
    card.classList.remove("is-revealed", "is-last");
    cardLines.replaceChildren();
    cardText.forEach(function (line) {
      const paragraph = document.createElement("p");
      paragraph.className = "card-line";
      paragraph.textContent = line;
      cardLines.appendChild(paragraph);
    });
    document.querySelector(".card-number").textContent = "0" + (index + 1);
    card.classList.toggle("is-last", index === config.cards.length - 1);
    document.querySelector(".card-progress").textContent = config.copy.cards.progress
      .replace("{current}", String(index + 1))
      .replace("{total}", String(config.cards.length));

    const nextButton = document.querySelector(".card-next");
    nextButton.querySelector("span:first-child").textContent = index === config.cards.length - 1
      ? config.copy.cards.finish
      : config.copy.cards.next;
    window.requestAnimationFrame(function () {
      card.classList.add("is-revealed");
    });
  }

  function openEnvelope() {
    if (envelopeOpened) {
      return;
    }
    envelopeOpened = true;
    const envelope = document.querySelector(".envelope");
    envelope.classList.add("is-open");
    envelope.setAttribute("aria-expanded", "true");
    window.setTimeout(function () {
      envelope.hidden = true;
      document.querySelector(".envelope-hint").hidden = true;
      document.querySelector(".greeting-card").hidden = false;
      document.querySelector(".card-controls").hidden = false;
      renderCard(0);
    }, 680);
  }

  function relationshipDuration() {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(config.relationshipStart);
    if (!match) {
      throw new Error("Tanggal jadian di config.js harus memakai format YYYY-MM-DD.");
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const startTime = Date.UTC(year, month - 1, day);
    const startDate = new Date(startTime);
    if (startDate.getUTCFullYear() !== year || startDate.getUTCMonth() !== month - 1 || startDate.getUTCDate() !== day) {
      throw new Error("Tanggal jadian di config.js bukan tanggal kalender yang valid.");
    }

    const now = new Date();
    const todayTime = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const days = Math.floor((todayTime - startTime) / 86400000);
    if (days < 0) {
      throw new Error("Tanggal jadian di config.js tidak boleh berada di masa depan.");
    }

    return {
      days: days,
      dateText: new Date(year, month - 1, day, 12).toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric"
      })
    };
  }

  function animateDaysTogether() {
    if (daysAnimated) {
      return;
    }
    daysAnimated = true;
    const duration = relationshipDuration();
    const numberElement = document.querySelector(".days-number");
    const counter = document.querySelector(".days-counter");
    const formatter = new Intl.NumberFormat("id-ID");
    document.querySelector(".days-since").textContent = config.copy.days.since.replace("{date}", duration.dateText);

    if (prefersReducedMotion.matches || duration.days === 0) {
      numberElement.textContent = formatter.format(duration.days);
      counter.setAttribute("aria-live", "polite");
      return;
    }

    const startedAt = performance.now();
    function updateNumber(now) {
      const progress = Math.min((now - startedAt) / 1400, 1);
      const easedProgress = 1 - Math.pow(1 - progress, 3);
      numberElement.textContent = formatter.format(Math.floor(duration.days * easedProgress));
      if (progress < 1) {
        window.requestAnimationFrame(updateNumber);
      } else {
        counter.setAttribute("aria-live", "polite");
      }
    }
    window.requestAnimationFrame(updateNumber);
  }

  function createPhotoImage(path, alt, frame) {
    const image = document.createElement("img");
    image.loading = "lazy";
    image.decoding = "async";
    image.alt = alt;
    image.addEventListener("error", function () {
      frame.classList.add("is-missing");
    }, { once: true });
    image.src = path;
    frame.appendChild(image);
    return image;
  }

  function initializeMap() {
    if (mapInitialized) {
      return;
    }
    if (!Array.isArray(config.stories) || config.stories.length !== 5) {
      throw new Error("config.js harus menyediakan lima cerita peta kenangan.");
    }
    mapInitialized = true;
    mapStoriesContainer.replaceChildren();
    const stories = config.stories.slice().reverse();

    stories.forEach(function (story) {
      if (!story || typeof story.title !== "string" || typeof story.story !== "string" || typeof story.photo !== "string") {
        throw new Error("Setiap cerita peta harus memiliki title, story, dan photo.");
      }
      const stop = document.createElement("article");
      stop.className = "memory-stop";

      const photoButton = document.createElement("button");
      photoButton.className = "map-photo-button";
      photoButton.type = "button";
      photoButton.setAttribute("aria-expanded", "false");
      photoButton.setAttribute("aria-label", config.accessibility.readStory.replace("{title}", story.title));

      const image = document.createElement("img");
      image.loading = "lazy";
      image.decoding = "async";
      image.alt = story.title;
      image.addEventListener("error", function () {
        photoButton.classList.add("is-missing");
      }, { once: true });
      image.src = story.photo;
      photoButton.appendChild(image);

      const pointCopy = document.createElement("span");
      pointCopy.className = "map-point-copy";
      const title = document.createElement("span");
      title.className = "map-point-title";
      title.textContent = story.title;
      const hint = document.createElement("span");
      hint.className = "map-point-hint";
      hint.textContent = config.copy.map.readStory;
      pointCopy.append(title, hint);
      photoButton.appendChild(pointCopy);

      const note = document.createElement("p");
      note.className = "memory-note";
      note.hidden = true;
      note.textContent = story.story;
      photoButton.addEventListener("click", function () {
        const willOpen = note.hidden;
        mapStoriesContainer.querySelectorAll(".memory-note").forEach(function (otherNote) {
          otherNote.hidden = true;
        });
        mapStoriesContainer.querySelectorAll(".map-photo-button").forEach(function (otherButton) {
          otherButton.setAttribute("aria-expanded", "false");
        });
        note.hidden = !willOpen;
        photoButton.setAttribute("aria-expanded", String(willOpen));
      });

      const connector = document.createElement("span");
      connector.className = "map-connector";
      connector.setAttribute("aria-hidden", "true");
      stop.append(photoButton, note, connector);
      mapStoriesContainer.appendChild(stop);
    });

    if (typeof IntersectionObserver === "function") {
      mapObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            mapObserver.unobserve(entry.target);
          }
        });
      }, { root: memoryScroller, threshold: 0.2 });
      mapStoriesContainer.querySelectorAll(".memory-stop").forEach(function (stop) {
        mapObserver.observe(stop);
      });
    } else {
      mapStoriesContainer.querySelectorAll(".memory-stop").forEach(function (stop) {
        stop.classList.add("is-visible");
      });
    }
  }

  function photoAlt(groupLabel, number) {
    return config.copy.gallery.photoAlt
      .replace("{group}", groupLabel)
      .replace("{number}", String(number));
  }

  function createFilmButton(groupLabel, photoIndex, path) {
    const button = document.createElement("button");
    button.className = "film-photo-button";
    button.type = "button";
    button.setAttribute("aria-label", config.accessibility.openPhoto
      .replace("{group}", groupLabel)
      .replace("{number}", String(photoIndex + 1)));
    button.addEventListener("click", function () {
      openPhoto(path, photoAlt(groupLabel, photoIndex + 1));
    });

    const frame = document.createElement("span");
    frame.className = "film-frame";
    createPhotoImage(path, photoAlt(groupLabel, photoIndex + 1), frame);
    button.appendChild(frame);
    return button;
  }

  function initializeGallery() {
    if (galleryInitialized) {
      return;
    }
    const groups = config.copy.gallery.groups;
    if (!Array.isArray(groups) || !groups.length) {
      throw new Error("config.js harus menyediakan kelompok foto untuk galeri.");
    }
    galleryInitialized = true;
    galleryGroupsContainer.replaceChildren();
    heartCollage.replaceChildren();

    const allPhotos = [];
    groups.forEach(function (group, groupIndex) {
      const photoPaths = config.photos[group.key];
      if (!Array.isArray(photoPaths) || photoPaths.length < 2) {
        throw new Error("Kelompok foto " + group.key + " harus memiliki minimal dua foto.");
      }
      const groupElement = document.createElement("section");
      groupElement.className = "gallery-group";
      const heading = document.createElement("h2");
      heading.className = "gallery-group-title";
      heading.textContent = group.label;
      groupElement.appendChild(heading);

      const bestLabel = document.createElement("span");
      bestLabel.className = "gallery-group-label";
      bestLabel.textContent = config.copy.gallery.bestLabel;
      groupElement.appendChild(bestLabel);

      const polaroid = document.createElement("button");
      polaroid.className = "polaroid-card";
      polaroid.type = "button";
      polaroid.style.animationDelay = groupIndex * 160 + "ms";
      polaroid.setAttribute("aria-pressed", "false");
      polaroid.setAttribute("aria-label", config.accessibility.flipPhoto.replace("{group}", group.label));
      const inner = document.createElement("span");
      inner.className = "polaroid-inner";
      const front = document.createElement("span");
      front.className = "polaroid-face polaroid-front";
      const photoFrame = document.createElement("span");
      photoFrame.className = "polaroid-photo";
      createPhotoImage(photoPaths[0], photoAlt(group.label, 1), photoFrame);
      const caption = document.createElement("span");
      caption.className = "polaroid-caption";
      caption.textContent = config.copy.gallery.flipHint;
      front.append(photoFrame, caption);

      const back = document.createElement("span");
      back.className = "polaroid-face polaroid-back";
      back.textContent = config.copy.gallery.photoMessage;
      inner.append(front, back);
      polaroid.appendChild(inner);
      polaroid.addEventListener("click", function () {
        const isFlipped = polaroid.classList.toggle("is-flipped");
        polaroid.setAttribute("aria-pressed", String(isFlipped));
      });
      groupElement.appendChild(polaroid);

      const filmLabel = document.createElement("span");
      filmLabel.className = "gallery-group-label";
      filmLabel.textContent = config.copy.gallery.filmLabel;
      groupElement.appendChild(filmLabel);

      const filmRows = document.createElement("div");
      filmRows.className = "film-rows";
      const remaining = photoPaths.slice(1).map(function (path, index) {
        return { path: path, photoIndex: index + 1 };
      });
      [remaining.filter(function (_, index) { return index % 2 === 0; }),
        remaining.filter(function (_, index) { return index % 2 === 1; })]
        .forEach(function (lanePhotos, laneIndex) {
          const lane = document.createElement("div");
          lane.className = "film-lane" + (laneIndex === 1 ? " is-reversed" : "");
          let resumeFilmTimer = null;
          lane.addEventListener("pointerdown", function () {
            window.clearTimeout(resumeFilmTimer);
            lane.classList.add("is-paused");
          });
          function resumeFilmAfterTouch() {
            window.clearTimeout(resumeFilmTimer);
            resumeFilmTimer = window.setTimeout(function () {
              lane.classList.remove("is-paused");
            }, 1300);
          }
          lane.addEventListener("pointerup", resumeFilmAfterTouch);
          lane.addEventListener("pointercancel", resumeFilmAfterTouch);
          const track = document.createElement("div");
          track.className = "film-track";
          lanePhotos.forEach(function (photo) {
            track.appendChild(createFilmButton(group.label, photo.photoIndex, photo.path));
          });

          const duplicate = document.createElement("div");
          duplicate.className = "film-duplicate";
          duplicate.setAttribute("aria-hidden", "true");
          lanePhotos.forEach(function (photo) {
            const duplicateButton = createFilmButton(group.label, photo.photoIndex, photo.path);
            duplicateButton.removeAttribute("aria-label");
            duplicateButton.tabIndex = -1;
            duplicate.appendChild(duplicateButton);
          });
          track.appendChild(duplicate);
          lane.appendChild(track);
          filmRows.appendChild(lane);
        });
      groupElement.appendChild(filmRows);
      galleryGroupsContainer.appendChild(groupElement);

      photoPaths.forEach(function (path, index) {
        allPhotos.push({ group: group.key, label: group.label, number: index + 1, path: path });
      });
    });

    const heartRows = [
      [1, 2, 4, 5, 7, 8, 10, 11],
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
      [2, 3, 4, 5, 6, 7, 8, 9, 10],
      [3, 4, 5, 6, 7, 8, 9],
      [4, 5, 6, 7, 8]
    ];
    const heartCells = heartRows.reduce(function (cells, columns, rowIndex) {
      columns.forEach(function (column) {
        cells.push({ row: rowIndex + 1, column: column });
      });
      return cells;
    }, []);
    heartCells.forEach(function (cell, index) {
      const photo = allPhotos[index % allPhotos.length];
      const frame = document.createElement("span");
      frame.className = "heart-cell";
      frame.style.gridRow = String(cell.row);
      frame.style.gridColumn = String(cell.column);
      frame.title = photoAlt(photo.label, photo.number);
      createPhotoImage(photo.path, "", frame);
      heartCollage.appendChild(frame);
    });
  }

  function openPhoto(path, alt) {
    photoDialog.classList.remove("is-missing");
    const fallback = document.querySelector(".photo-dialog-fallback");
    fallback.hidden = true;
    fallback.textContent = config.copy.gallery.missingPhoto;
    photoDialogImage.alt = alt || config.copy.gallery.enlargedPhotoAlt;
    photoDialogImage.src = path;
    photoDialogImage.onerror = function () {
      photoDialog.classList.add("is-missing");
      fallback.hidden = false;
    };
    photoDialogImage.onload = function () {
      fallback.hidden = true;
    };
    if (typeof photoDialog.showModal === "function") {
      photoDialog.showModal();
    } else {
      photoDialog.setAttribute("open", "");
    }
  }

  function initializeLetter() {
    if (letterInitialized) {
      return;
    }
    letterInitialized = true;
    letterParagraphs.replaceChildren();
    if (!Array.isArray(config.copy.letter.paragraphs) || !config.copy.letter.paragraphs.length) {
      throw new Error("config.js harus menyediakan paragraf surat.");
    }
    config.copy.letter.paragraphs.forEach(function (text) {
      const paragraph = document.createElement("p");
      paragraph.className = "letter-paragraph";
      paragraph.textContent = text;
      letterParagraphs.appendChild(paragraph);
    });
  }

  function revealLetterParagraphs() {
    const paragraphs = letterParagraphs.querySelectorAll(".letter-paragraph");
    if (typeof IntersectionObserver !== "function") {
      paragraphs.forEach(function (paragraph) {
        paragraph.classList.add("is-visible");
      });
      return;
    }
    if (!letterObserver) {
      letterObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            letterObserver.unobserve(entry.target);
          }
        });
      }, { threshold: 0.18, rootMargin: "0px 0px -5% 0px" });
    }
    paragraphs.forEach(function (paragraph) {
      if (!paragraph.classList.contains("is-visible")) {
        letterObserver.observe(paragraph);
      }
    });
  }

  enterButton.addEventListener("click", function () {
    hasEntered = true;
    musicToggle.disabled = false;
    setScreen("home");
    if (audio.paused) {
      playMusic();
    }
  });

  musicToggle.addEventListener("click", function () {
    if (!hasEntered) {
      return;
    }
    if (audio.paused) {
      playMusic();
    } else {
      audio.pause();
      setMusicState(false);
      musicMessage.textContent = "";
    }
  });

  audio.addEventListener("error", showMusicError);
  audio.addEventListener("play", function () {
    setMusicState(true);
  });
  audio.addEventListener("pause", function () {
    setMusicState(false);
  });

  document.querySelector(".home-next").addEventListener("click", function () {
    setScreen("candle");
  });

  document.querySelector(".flame-button").addEventListener("click", function () {
    if (candleBlown) {
      return;
    }
    candleBlown = true;
    document.querySelector(".cake-scene").classList.add("is-blown");
    document.querySelector(".wish-message").textContent = config.copy.candle.wished;
    document.querySelector(".candle-next").disabled = false;
    document.querySelector(".flame-button").disabled = true;
    burstConfetti(28);
  });

  document.querySelector(".candle-next").addEventListener("click", function () {
    if (candleBlown) {
      setScreen("cards");
    }
  });

  document.querySelector(".envelope").addEventListener("click", openEnvelope);
  document.querySelector(".card-next").addEventListener("click", function () {
    if (currentCard < config.cards.length - 1) {
      renderCard(currentCard + 1);
      return;
    }
    setScreen("days");
  });

  document.querySelector(".days-next").addEventListener("click", function () {
    initializeMap();
    setScreen("map");
  });

  document.querySelector(".map-next").addEventListener("click", function () {
    initializeGallery();
    setScreen("gallery");
  });

  document.querySelector(".gallery-next").addEventListener("click", function () {
    initializeLetter();
    setScreen("letter");
  });

  document.querySelector(".letter-next").addEventListener("click", function () {
    setScreen("quiz");
  });

  const answerYes = document.querySelector(".answer-yes");
  const answerNo = document.querySelector(".answer-no");
  const noZone = document.querySelector(".no-zone");
  answerNo.addEventListener("pointerenter", moveNoAnswer);
  answerNo.addEventListener("pointerdown", moveNoAnswer);
  answerNo.addEventListener("focus", moveNoAnswer);
  answerNo.addEventListener("click", moveNoAnswer);
  answerYes.addEventListener("click", function () {
    if (questionAnswered) {
      return;
    }
    questionAnswered = true;
    noZone.hidden = true;
    answerYes.setAttribute("aria-pressed", "true");
    document.querySelector(".quiz-response").textContent = config.copy.quiz.answer;
    document.querySelector(".quiz-next").hidden = false;
    burstHearts(38);
  });
  document.querySelector(".quiz-next").addEventListener("click", function () {
    setScreen("surprise");
  });
  document.querySelector(".surprise-next").addEventListener("click", function () {
    setScreen("coupons");
  });

  document.querySelector(".photo-dialog-close").addEventListener("click", function () {
    if (typeof photoDialog.close === "function") {
      photoDialog.close();
    } else {
      photoDialog.removeAttribute("open");
    }
  });
  photoDialog.addEventListener("click", function (event) {
    if (event.target === photoDialog && typeof photoDialog.close === "function") {
      photoDialog.close();
    }
  });

  const greetingCard = document.querySelector(".greeting-card");
  greetingCard.addEventListener("pointerdown", function (event) {
    swipeStartX = event.clientX;
  });
  greetingCard.addEventListener("pointerup", function (event) {
    if (swipeStartX === null) {
      return;
    }
    const distance = event.clientX - swipeStartX;
    swipeStartX = null;
    if (Math.abs(distance) < 55) {
      return;
    }
    if (distance < 0 && currentCard < config.cards.length - 1) {
      renderCard(currentCard + 1);
    } else if (distance > 0 && currentCard > 0) {
      renderCard(currentCard - 1);
    }
  });
  greetingCard.addEventListener("pointercancel", function () {
    swipeStartX = null;
  });

  playMusic();
  loadHeroPhoto();
})();
