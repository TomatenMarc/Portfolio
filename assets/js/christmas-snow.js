(function () {
  "use strict";

  var dateParts = new Intl.DateTimeFormat("en", {
    timeZone: "Europe/Berlin",
    month: "numeric",
    day: "numeric"
  }).formatToParts(new Date());
  var month = Number(dateParts.find(function (part) {
    return part.type === "month";
  }).value);
  var day = Number(dateParts.find(function (part) {
    return part.type === "day";
  }).value);

  if (month !== 12 || day !== 24) {
    return;
  }

  document.body.classList.add("christmas-theme");

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var canvas = document.createElement("canvas");
  var context = canvas.getContext("2d");
  var flakes = [];
  var fallingSnow = [];
  var piles = [];
  var elf = null;
  var sleigh = null;
  var ledges = Array.prototype.map.call(document.querySelectorAll("img, iframe, hr"), function (element) {
    return { element: element, piles: [], rect: null, collapsing: false };
  });
  var running = !reduceMotion;
  var pixelRatio = 1;
  var width = 0;
  var height = 0;
  var binWidth = 4;

  canvas.className = "snow-canvas";
  canvas.setAttribute("aria-hidden", "true");

  document.body.appendChild(canvas);

  function resize() {
    pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    canvas.style.width = width + "px";
    canvas.style.height = height + "px";
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

    var binCount = Math.ceil(width / binWidth);
    var previous = piles;
    piles = new Array(binCount);

    for (var i = 0; i < binCount; i += 1) {
      var previousIndex = Math.floor((i * previous.length) / binCount);
      piles[i] = previous[previousIndex] || (2 + Math.random() * 2);
    }

    var targetCount = reduceMotion ? 28 : Math.min(180, Math.floor((width * height) / 9000));
    while (flakes.length < targetCount) {
      flakes.push(createFlake(true));
    }
    if (flakes.length > targetCount) {
      flakes.length = targetCount;
    }
  }

  function createFlake(anywhere) {
    var radius = 1.2 + Math.random() * 2.8;
    return {
      x: Math.random() * width,
      y: anywhere ? Math.random() * height : -radius - Math.random() * 40,
      radius: radius,
      speed: 0.45 + Math.random() * 1.25,
      drift: (Math.random() - 0.5) * 0.45,
      phase: Math.random() * Math.PI * 2,
      opacity: 0.55 + Math.random() * 0.45
    };
  }

  function deposit(flake, snow, left, maxHeight) {
    var centerBin = Math.max(0, Math.min(snow.length - 1, Math.floor((flake.x - left) / binWidth)));
    var spread = 1 + Math.floor(flake.radius);
    var totalWeight = 0;
    for (var n = -spread; n <= spread; n += 1) {
      if (centerBin + n >= 0 && centerBin + n < snow.length) {
        totalWeight += 1 - Math.abs(n) / (spread + 1);
      }
    }
    var amount = flake.amount === undefined ? totalWeight * flake.radius * 0.9 : flake.amount;
    for (var offset = -spread; offset <= spread; offset += 1) {
      var index = centerBin + offset;
      if (index >= 0 && index < snow.length) {
        var edgeFalloff = 1 - Math.abs(offset) / (spread + 1);
        snow[index] = Math.min(maxHeight, snow[index] + amount * edgeFalloff / totalWeight);
      }
    }
  }

  function releaseSnow(ledge, x, amount, direction) {
    if (fallingSnow.length >= 120) {
      return false;
    }

    var radius = Math.max(2, Math.min(5, Math.sqrt(amount) * 1.4));
    fallingSnow.push({
      x: Math.max(0, Math.min(width - 0.01, x)),
      y: ledge.rect.top - radius,
      radius: radius,
      speed: 1.2 + Math.random(),
      drift: direction * 0.5,
      phase: Math.random() * Math.PI * 2,
      opacity: 0.95,
      amount: amount,
      source: ledge
    });
    return true;
  }

  function shedSnow(ledge) {
    var snow = ledge.piles;
    if (!snow.length || ledge.rect.top < 0 || ledge.rect.top >= height) {
      return;
    }

    var total = 0;
    for (var i = 0; i < snow.length; i += 1) {
      total += snow[i];
    }
    if (total / snow.length > 11) {
      ledge.collapsing = true;
    }

    if (ledge.collapsing) {
      for (var start = 0; start < snow.length; start += 4) {
        var amount = 0;
        var weightedX = 0;
        var end = Math.min(start + 4, snow.length);
        for (var j = start; j < end; j += 1) {
          amount += snow[j];
          weightedX += snow[j] * (j + 0.5);
        }
        if (amount > 0) {
          if (!releaseSnow(ledge, ledge.rect.left + weightedX / amount * binWidth, amount, 0)) {
            return;
          }
          for (var k = start; k < end; k += 1) {
            snow[k] = 0;
          }
        }
      }
      ledge.collapsing = false;
      return;
    }

    for (var bin = 1; bin < snow.length - 1; bin += 1) {
      if (snow[bin] > 14) {
        var neighbor = bin < snow.length / 2 ? bin - 1 : bin + 1;
        var moved = Math.min(1, (snow[bin] - 14) * 0.3);
        snow[bin] -= moved;
        snow[neighbor] += moved;
      }
    }

    [0, snow.length - 1].forEach(function (edge, index) {
      var x = index === 0 ? ledge.rect.left - 2 : ledge.rect.right + 2;
      if (snow[edge] > 8 && x >= 0 && x < width) {
        var amount = Math.min(4, snow[edge] - 5);
        if (releaseSnow(ledge, x, amount, index === 0 ? -1 : 1)) {
          snow[edge] -= amount;
        }
      }
    });
  }

  function updateLedges() {
    ledges.forEach(function (ledge) {
      var rect = ledge.element.getBoundingClientRect();
      ledge.rect = rect;
      var binCount = Math.ceil(rect.width / binWidth);
      if (binCount !== ledge.piles.length) {
        var previous = ledge.piles;
        ledge.piles = new Array(binCount);
        for (var i = 0; i < binCount; i += 1) {
          ledge.piles[i] = previous[Math.floor(i * previous.length / binCount)] || 0;
        }
      }
    });
    ledges.sort(function (a, b) { return a.rect.top - b.rect.top; });
  }

  function drawPile(snow, left, top, pileWidth) {
    if (!snow.length) {
      return;
    }

    context.beginPath();
    context.moveTo(left, top);

    for (var i = 0; i < snow.length; i += 1) {
      var x = left + i * binWidth;
      context.lineTo(x, top - snow[i]);
    }

    context.lineTo(left + pileWidth, top);
    context.closePath();
    context.fillStyle = "rgba(255, 255, 255, 0.96)";
    context.fill();

    context.beginPath();
    for (var j = 0; j < snow.length; j += 1) {
      var pileX = left + j * binWidth;
      var pileY = top - snow[j] - 1;
      if (j === 0) {
        context.moveTo(pileX, pileY);
      } else {
        context.lineTo(pileX, pileY);
      }
    }
    context.strokeStyle = "rgba(202, 225, 235, 0.72)";
    context.lineWidth = 1;
    context.stroke();
  }

  function updateFlakes(snowflakes, isFallingSnow) {
    for (var i = snowflakes.length - 1; i >= 0; i -= 1) {
      var flake = snowflakes[i];
      var previousBottom = flake.y + flake.radius;
      flake.phase += 0.012;
      flake.y += flake.speed;
      flake.x += flake.drift + Math.sin(flake.phase) * 0.28;
      if (isFallingSnow) {
        flake.x = Math.max(0, Math.min(width - 0.01, flake.x));
      }

      var landed = false;
      for (var j = 0; j < ledges.length; j += 1) {
        var ledge = ledges[j];
        var rect = ledge.rect;
        if (flake.source === ledge || !ledge.piles.length || rect.bottom < 0 || rect.top > height ||
            flake.x < rect.left || flake.x >= rect.right) {
          continue;
        }
        var ledgeBin = Math.floor((flake.x - rect.left) / binWidth);
        var ledgeSurface = rect.top - ledge.piles[ledgeBin];
        if (previousBottom <= ledgeSurface && flake.y + flake.radius >= ledgeSurface) {
          deposit(flake, ledge.piles, rect.left, Infinity);
          landed = true;
          break;
        }
      }
      if (landed) {
        if (isFallingSnow) {
          snowflakes.splice(i, 1);
        } else {
          snowflakes[i] = createFlake(false);
        }
        continue;
      }

      var binIndex = Math.max(0, Math.min(piles.length - 1, Math.floor(flake.x / binWidth)));
      var surface = height - (piles[binIndex] || 0);

      if (flake.y + flake.radius >= surface) {
        deposit(flake, piles, 0, height * 0.22);
        if (isFallingSnow) {
          snowflakes.splice(i, 1);
        } else {
          snowflakes[i] = createFlake(false);
        }
      } else if (flake.x < -8 || flake.x > width + 8 || flake.y > height + 10) {
        if (isFallingSnow) {
          snowflakes.splice(i, 1);
        } else {
          snowflakes[i] = createFlake(false);
        }
      }
    }
  }

  function updateElf() {
    if (!piles.length) {
      return;
    }

    if (!elf) {
      var total = 0;
      for (var i = 0; i < piles.length; i += 1) {
        total += piles[i];
      }
      if (total / piles.length < Math.max(6, Math.min(30, height * 0.06))) {
        return;
      }
      elf = { x: -40, nextBin: 0, collected: 0 };
    }

    elf.x += 2;
    while (elf.nextBin < piles.length && elf.nextBin * binWidth <= elf.x) {
      var bin = elf.nextBin;
      elf.collected += Math.max(0, piles[bin] - 2);
      piles[bin] = Math.min(piles[bin], 2);
      elf.nextBin += 1;
    }
    if (elf.x > width + 40) {
      elf = null;
    }
  }

  function drawElf() {
    if (!elf) {
      return;
    }

    var bin = Math.max(0, Math.min(piles.length - 1, Math.floor(elf.x / binWidth)));
    var ground = height - piles[bin];
    var step = Math.sin(elf.x * 0.15) * 3;
    context.save();
    context.translate(elf.x, ground);

    context.fillStyle = "#8b5e3c";
    context.beginPath();
    context.ellipse(-18, -12, 12, 10, 0, 0, Math.PI * 2);
    context.fill();
    if (elf.collected > 0) {
      context.fillStyle = "#ffffff";
      context.beginPath();
      context.ellipse(-18, -20, 10, Math.min(6, 2 + elf.collected / 80), 0, 0, Math.PI * 2);
      context.fill();
    }

    context.strokeStyle = "#4b2e20";
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(-3, -9);
    context.lineTo(-5 - step, -2);
    context.moveTo(3, -9);
    context.lineTo(5 + step, -2);
    context.stroke();

    context.fillStyle = "#166534";
    context.fillRect(-8, -27, 16, 19);
    context.fillStyle = "#b91c1c";
    context.fillRect(-8, -15, 16, 3);

    context.fillStyle = "#f4c6a5";
    context.beginPath();
    context.arc(0, -32, 8, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.moveTo(-6, -34);
    context.lineTo(-13, -38);
    context.lineTo(-8, -29);
    context.closePath();
    context.fill();

    context.fillStyle = "#b91c1c";
    context.beginPath();
    context.moveTo(-9, -38);
    context.lineTo(1, -52);
    context.lineTo(9, -38);
    context.closePath();
    context.fill();
    context.fillStyle = "#ffffff";
    context.fillRect(-9, -40, 18, 3);
    context.beginPath();
    context.arc(1, -52, 2.5, 0, Math.PI * 2);
    context.fill();

    context.fillStyle = "#283229";
    context.beginPath();
    context.arc(3, -33, 1, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function createSleigh(time, edge, previous) {
    var startX = previous ? Math.max(0, Math.min(width, previous.x)) : Math.min(80, width / 2);
    var startY = previous ? Math.max(0, Math.min(height, previous.y)) : height * 0.3;
    var angle = 0;
    if (edge === "left") {
      startX = 0;
    } else if (edge === "right") {
      startX = width;
      angle = Math.PI;
    } else if (edge === "top") {
      startY = 0;
      angle = Math.PI / 2;
    } else if (edge === "bottom") {
      startY = height;
      angle = -Math.PI / 2;
    }

    return {
      x: startX,
      y: startY,
      angle: angle,
      targetAngle: angle,
      state: "flying",
      nextTurn: time + 1500,
      nextMessage: time + 10000,
      message: null,
      messageUntil: 0,
      lastTime: time,
      trail: [
        { x: startX - Math.cos(angle) * 100, y: startY - Math.sin(angle) * 100 },
        { x: startX, y: startY }
      ]
    };
  }

  function updateSleigh(time) {
    if (!sleigh) {
      sleigh = createSleigh(time);
    } else if (sleigh.state === "away") {
      if (time < sleigh.returnTime) {
        return;
      }
      sleigh = createSleigh(time, sleigh.exitEdge, sleigh);
    }

    var elapsed = Math.min(Math.max(0, time - sleigh.lastTime), 50) / 1000;
    sleigh.lastTime = time;
    if (sleigh.state === "flying" && time >= sleigh.nextMessage) {
      var choices = ["Merry Christmas!", "Ho ho ho!", null, "leave"];
      var choice = choices[Math.floor(Math.random() * choices.length)];
      sleigh.message = choice === "leave" ? null : choice;
      sleigh.messageUntil = time + 4000;
      sleigh.nextMessage = time + 10000;
      if (choice === "leave") {
        var edges = [
          { name: "left", distance: sleigh.x, angle: Math.PI },
          { name: "right", distance: width - sleigh.x, angle: 0 },
          { name: "top", distance: sleigh.y, angle: -Math.PI / 2 },
          { name: "bottom", distance: height - sleigh.y, angle: Math.PI / 2 }
        ];
        edges.sort(function (a, b) { return a.distance - b.distance; });
        sleigh.state = "leaving";
        sleigh.exitEdge = edges[0].name;
        sleigh.targetAngle = edges[0].angle;
      }
    }
    if (sleigh.state === "flying" && time >= sleigh.nextTurn) {
      sleigh.targetAngle = sleigh.angle + (Math.random() - 0.5) * Math.PI * 1.5;
      sleigh.nextTurn = time + 1500 + Math.random() * 2000;
    }

    var marginX = Math.min(120, width * 0.25);
    var marginY = Math.min(100, height * 0.25);
    var lookX = sleigh.x + Math.cos(sleigh.angle) * 100;
    var lookY = sleigh.y + Math.sin(sleigh.angle) * 100;
    if (sleigh.state === "flying" && (lookX < marginX || lookX > width - marginX ||
        lookY < marginY || lookY > height - marginY)) {
      sleigh.targetAngle = Math.atan2(height / 2 - sleigh.y, width / 2 - sleigh.x);
    }

    var difference = Math.atan2(
      Math.sin(sleigh.targetAngle - sleigh.angle),
      Math.cos(sleigh.targetAngle - sleigh.angle)
    );
    sleigh.angle += Math.max(-1.6 * elapsed, Math.min(1.6 * elapsed, difference));
    sleigh.x += Math.cos(sleigh.angle) * 130 * elapsed;
    sleigh.y += Math.sin(sleigh.angle) * 130 * elapsed;
    if (sleigh.state === "flying") {
      sleigh.x = Math.max(0, Math.min(width, sleigh.x));
      sleigh.y = Math.max(0, Math.min(height, sleigh.y));
    }
    var lastPoint = sleigh.trail[sleigh.trail.length - 1];
    if (sleigh.x !== lastPoint.x || sleigh.y !== lastPoint.y) {
      sleigh.trail.push({ x: sleigh.x, y: sleigh.y });
    }

    var distance = 0;
    for (var i = sleigh.trail.length - 1; i > 0; i -= 1) {
      distance += Math.hypot(
        sleigh.trail[i].x - sleigh.trail[i - 1].x,
        sleigh.trail[i].y - sleigh.trail[i - 1].y
      );
      if (distance >= 100) {
        sleigh.trail.splice(0, i - 1);
        break;
      }
    }

    if (sleigh.state === "leaving") {
      var cart = sleighPosition();
      if ((sleigh.exitEdge === "left" && Math.max(sleigh.x, cart.x) < -80) ||
          (sleigh.exitEdge === "right" && Math.min(sleigh.x, cart.x) > width + 80) ||
          (sleigh.exitEdge === "top" && Math.max(sleigh.y, cart.y) < -80) ||
          (sleigh.exitEdge === "bottom" && Math.min(sleigh.y, cart.y) > height + 80)) {
        sleigh.state = "away";
        sleigh.returnTime = time + 10000;
      }
    }
  }

  function sleighPosition() {
    var remaining = 90;
    var trail = sleigh.trail;
    for (var i = trail.length - 1; i > 0; i -= 1) {
      var current = trail[i];
      var previous = trail[i - 1];
      var dx = current.x - previous.x;
      var dy = current.y - previous.y;
      var distance = Math.hypot(dx, dy);
      if (distance >= remaining) {
        return {
          x: current.x - dx * remaining / distance,
          y: current.y - dy * remaining / distance,
          angle: Math.atan2(dy, dx)
        };
      }
      remaining -= distance;
    }
    return { x: trail[0].x, y: trail[0].y, angle: sleigh.angle };
  }

  function orientFlight(angle) {
    if (Math.cos(angle) < 0) {
      context.rotate(angle - Math.PI);
      context.scale(-1, 1);
    } else {
      context.rotate(angle);
    }
  }

  function drawSantaMessage(cart, time) {
    if (!sleigh.message || time >= sleigh.messageUntil || width < 16 || height < 40) {
      return;
    }

    context.save();
    context.font = "bold 13px sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    var bubbleWidth = Math.min(width - 8, context.measureText(sleigh.message).width + 24);
    var bubbleHeight = 30;
    var left = Math.max(4, Math.min(width - bubbleWidth - 4, cart.x - bubbleWidth / 2));
    var above = cart.y >= 85;
    var top = above ? cart.y - 85 : cart.y + 45;
    top = Math.max(4, Math.min(height - bubbleHeight - 4, top));
    var tailX = Math.max(left + 8, Math.min(left + bubbleWidth - 8, cart.x));
    var tailY = above ? top + bubbleHeight : top;

    context.fillStyle = "#ffffff";
    context.strokeStyle = "#b91c1c";
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(tailX - 5, tailY);
    context.lineTo(cart.x, above ? cart.y - 45 : cart.y + 25);
    context.lineTo(tailX + 5, tailY);
    context.closePath();
    context.fill();
    context.stroke();
    context.beginPath();
    context.roundRect(left, top, bubbleWidth, bubbleHeight, 8);
    context.fill();
    context.stroke();
    context.fillStyle = "#283229";
    context.fillText(sleigh.message, left + bubbleWidth / 2, top + bubbleHeight / 2, bubbleWidth - 12);
    context.restore();
  }

  function drawSleigh(time) {
    if (!sleigh || sleigh.state === "away") {
      return;
    }

    var x = sleigh.x;
    var y = sleigh.y;
    var angle = sleigh.angle;
    var cart = sleighPosition();
    var side = Math.cos(angle) < 0 ? -1 : 1;
    var beamX = x + Math.cos(angle) * 31 + side * Math.sin(angle) * 10;
    var beamY = y + Math.sin(angle) * 31 - side * Math.cos(angle) * 10;
    var beamAngle = angle + Math.sin(time / 900) * 0.6;
    var beamLength = Math.min(200, height * 0.35);
    var endX = beamX + Math.cos(beamAngle) * beamLength;
    var endY = beamY + Math.sin(beamAngle) * beamLength;
    var beam = context.createLinearGradient(beamX, beamY, endX, endY);
    beam.addColorStop(0, "rgba(255, 215, 112, 0.45)");
    beam.addColorStop(1, "rgba(255, 215, 112, 0)");
    context.fillStyle = beam;
    context.beginPath();
    context.moveTo(beamX, beamY);
    context.lineTo(endX + Math.sin(beamAngle) * 35, endY - Math.cos(beamAngle) * 35);
    context.lineTo(endX - Math.sin(beamAngle) * 35, endY + Math.cos(beamAngle) * 35);
    context.closePath();
    context.fill();

    context.strokeStyle = "#806238";
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(cart.x + Math.cos(cart.angle) * 28, cart.y + Math.sin(cart.angle) * 28);
    context.lineTo(x - Math.cos(angle) * 20, y - Math.sin(angle) * 20);
    context.stroke();

    context.save();
    context.translate(cart.x, cart.y);
    orientFlight(cart.angle);
    context.fillStyle = "#8b5e3c";
    context.beginPath();
    context.ellipse(-18, -8, 13, 14, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#b91c1c";
    context.beginPath();
    context.moveTo(-30, 0);
    context.lineTo(32, 0);
    context.lineTo(24, 15);
    context.lineTo(-23, 15);
    context.closePath();
    context.fill();
    context.strokeStyle = "#d9a441";
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(-28, 20);
    context.lineTo(28, 20);
    context.lineTo(34, 15);
    context.stroke();

    var turn = Math.sin(angle - cart.angle);
    var wobble = Math.sin(time / 260) * 0.18 - turn * 0.25;
    var armWave = Math.sin(time / 180) * 4;
    context.save();
    context.translate(4, 0);
    context.rotate(wobble);
    context.translate(-4, 0);
    context.strokeStyle = "#b91c1c";
    context.lineWidth = 6;
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(-2, -15);
    context.lineTo(-15, -20);
    context.lineTo(-20, -29 - armWave);
    context.moveTo(10, -15);
    context.lineTo(20, -22);
    context.lineTo(24, -31 + armWave);
    context.stroke();
    context.fillStyle = "#f4c6a5";
    context.beginPath();
    context.arc(-20, -29 - armWave, 3, 0, Math.PI * 2);
    context.moveTo(27, -31 + armWave);
    context.arc(24, -31 + armWave, 3, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#b91c1c";
    context.fillRect(-6, -19, 20, 19);
    context.fillStyle = "#f4c6a5";
    context.beginPath();
    context.arc(5, -24, 8, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#ffffff";
    context.beginPath();
    context.ellipse(9, -18, 7, 6, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#283229";
    context.beginPath();
    context.arc(4, -26, 1.2, 0, Math.PI * 2);
    context.moveTo(11.2, -26);
    context.arc(10, -26, 1.2, 0, Math.PI * 2);
    context.fill();

    context.save();
    context.translate(4, -30);
    context.rotate(Math.sin(time / 180) * 0.25 + turn * 0.35);
    context.fillStyle = "#b91c1c";
    context.beginPath();
    context.moveTo(-8, 0);
    context.lineTo(-2, -14);
    context.lineTo(9, 0);
    context.closePath();
    context.fill();
    context.fillStyle = "#ffffff";
    context.fillRect(-8, -2, 17, 3);
    context.beginPath();
    context.arc(-2, -14, 2.5, 0, Math.PI * 2);
    context.fill();
    context.restore();
    context.restore();
    context.restore();

    context.save();
    context.translate(x, y);
    orientFlight(angle);
    context.fillStyle = "#8a5634";
    context.beginPath();
    context.ellipse(0, 0, 22, 10, 0, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.ellipse(21, -9, 10, 8, -0.3, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = "#70432a";
    context.lineWidth = 3;
    var stride = Math.sin(time / 140) * 5;
    context.beginPath();
    context.moveTo(-13, 6);
    context.lineTo(-17 - stride, 17);
    context.moveTo(-3, 7);
    context.lineTo(0 + stride, 17);
    context.moveTo(10, 7);
    context.lineTo(13 - stride, 17);
    context.moveTo(17, 5);
    context.lineTo(23 + stride, 14);
    context.moveTo(20, -15);
    context.lineTo(16, -25);
    context.lineTo(11, -29);
    context.moveTo(16, -25);
    context.lineTo(17, -31);
    context.moveTo(24, -15);
    context.lineTo(27, -25);
    context.lineTo(32, -28);
    context.moveTo(27, -25);
    context.lineTo(26, -31);
    context.stroke();
    context.fillStyle = "#ffffff";
    context.beginPath();
    context.arc(25, -11, 1.5, 0, Math.PI * 2);
    context.fill();
    context.shadowColor = "#ff3636";
    context.shadowBlur = 12;
    context.fillStyle = "#ff3030";
    context.beginPath();
    context.arc(31, -10, 4, 0, Math.PI * 2);
    context.fill();
    context.restore();
    drawSantaMessage(cart, time);
  }

  function updateAndDraw(time) {
    context.clearRect(0, 0, width, height);
    updateLedges();

    if (running) {
      updateFlakes(flakes, false);
      updateFlakes(fallingSnow, true);
      ledges.forEach(shedSnow);
      updateElf();
      updateSleigh(time);
    }

    drawPile(piles, 0, height, width);
    ledges.forEach(function (ledge) {
      if (ledge.rect.bottom >= 0 && ledge.rect.top <= height &&
          ledge.piles.some(function (depth) { return depth > 0; })) {
        drawPile(ledge.piles, ledge.rect.left, ledge.rect.top, ledge.rect.width);
      }
    });

    context.fillStyle = "#ffffff";
    [flakes, fallingSnow].forEach(function (snowflakes) {
      snowflakes.forEach(function (snow) {
        context.globalAlpha = snow.opacity;
        context.beginPath();
        context.arc(snow.x, snow.y, snow.radius, 0, Math.PI * 2);
        context.fill();
      });
    });
    context.globalAlpha = 1;
    drawElf();
    drawSleigh(time);

    window.requestAnimationFrame(updateAndDraw);
  }

  window.addEventListener("resize", resize);
  resize();
  window.requestAnimationFrame(updateAndDraw);
})();
