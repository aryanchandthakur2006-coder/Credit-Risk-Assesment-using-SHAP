const $ = id => document.getElementById(id);
const form = $('form'), panel = $('result');
const defaults = { person_home_ownership: 'RENT', cb_person_default_on_file: 'N', loan_grade: 'B' };

// Build the sliding segmented controls
document.querySelectorAll('[data-options]').forEach(box => {
  const { name, label, options } = box.dataset;
  const list = options.split(',').map(o => o.split(':'));
  box.innerHTML = `<div class="label">${label}</div><div class="seg" role="radiogroup" aria-label="${label}"><b></b>${list.map(([v, t]) =>
    `<label><input type="radio" name="${name}" value="${v}" ${v === defaults[name] ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div>`;
  const seg = box.querySelector('.seg');
  const move = () => seg.style.setProperty('--i', list.findIndex(([v]) => v === form.elements[name].value));
  seg.style.setProperty('--n', list.length);
  seg.addEventListener('change', move);
  move();
});

const ratio = () => {
  const income = Number(form.person_income.value);
  return income > 0 ? Number(form.loan_amnt.value) / income : 0;
};

function showRatio() {
  $('ratio').value = (ratio() * 100).toFixed(0) + '%';
  $('ratioBar').style.transform = `scaleX(${Math.min(ratio(), 1)})`;
}

let version = 0; // tracks edits, so an old answer is marked as old
form.addEventListener('input', () => {
  version++;
  showRatio();
  if (panel.matches('.low, .high')) {
    panel.classList.add('stale');
    $('detail').textContent = 'Inputs changed. Check risk again to update.';
  }
});
showRatio();

function setDial(p) {
  $('arc').style.strokeDashoffset = 100 - p * 100;
  $('needle').style.transform = `rotate(${p * 180 - 90}deg)`;
}

function countUp(target) {
  const start = performance.now();
  const step = now => {
    const t = Math.max(0, Math.min((now - start) / 1100, 1));
    $('percent').textContent = (target * 100 * (1 - (1 - t) ** 3)).toFixed(1) + '%';
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

form.addEventListener('submit', async e => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  ['person_age', 'person_income', 'person_emp_length', 'loan_amnt', 'loan_int_rate', 'cb_person_cred_hist_length']
    .forEach(k => data[k] = Number(data[k]));
  data.loan_percent_income = Number(ratio().toFixed(2));

  const sent = version;
  $('submit').disabled = true;
  $('submit').textContent = 'Checking…';
  panel.className = 'loading';
  $('percent').textContent = '…';
  $('verdict').textContent = 'Checking';
  $('detail').textContent = 'Sending the application to the model.';
  const slow = setTimeout(() => $('detail').textContent = 'The server is waking up. This can take a minute.', 4000);
  if (innerWidth <= 780) panel.scrollIntoView({ behavior: 'smooth' });

  try {
    const res = await fetch('/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!res.ok) throw new Error(res.status === 422 ? 'Check that age and credit history are whole numbers.' : `The server returned error ${res.status}. Check the Render logs.`);
    const r = await res.json();
    const high = r.default_prediction === 1;
    panel.className = high ? 'high' : 'low';
    setDial(r.default_probability);
    countUp(r.default_probability);
    $('tick').style.transform = `rotate(${r.threshold * 180 - 90}deg)`;
    $('tick').style.opacity = 1;
    $('verdict').textContent = r.Result;
    $('detail').textContent = `The probability of default is ${high ? 'at or above' : 'below'} the ${(r.threshold * 100).toFixed(1)}% cut-off (yellow mark).`;
    if (sent !== version) panel.classList.add('stale');
  } catch (err) {
    panel.className = '';
    setDial(0);
    $('tick').style.opacity = 0;
    $('percent').textContent = '–';
    $('verdict').textContent = 'Could not get a result';
    $('detail').textContent = err instanceof TypeError ? 'The server could not be reached. Check your connection and try again.' : err.message;
  } finally {
    clearTimeout(slow);
    $('submit').disabled = false;
    $('submit').textContent = 'Check risk';
  }
});
