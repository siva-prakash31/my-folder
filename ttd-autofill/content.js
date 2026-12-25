// ============================================================
// TTD AUTOFILL — inject.js (runs in the page's MAIN world)
// Same logic as v3 — moved here unchanged, because the logic was
// never the problem. This file must run in the MAIN world (the
// same realm as Angular/Zone.js) so the native-setter bypass
// actually registers with Angular's own form-control state,
// instead of writing to a pristine, unwatched copy in an isolated
// content-script world.
// ============================================================

// DIAGNOSTIC: after reloading, open the TTD page's console and type
// window.__ttdWorldCheck — if it prints "main-world-active", this file is
// genuinely running in the page's own realm. If it prints undefined, the
// manifest change isn't taking effect and that's the real problem to chase.
window.__ttdWorldCheck = 'main-world-active';

// 1. Pre-fill your group's details here
const pilgrims = [
   // IMP: Select the gender and ID proof Manually in the Browser for Human interactive detection once other fields are filled automatically
  
   { name: "Firstname Lastname", age: "30", gender: "Male", idType: "Aadhar", idNum: "123456789012" },
  { name: "Second Person", age: "28", gender: "Female", idType: "Aadhar", idNum: "123456789013" },
];

// 2. Pre-fill your contact details here
const contactDetails = {
  email: "your.email@example.com",
  city: "Hyderabad",
  state: "Telangana",
  country: "India",
  pincode: "500001"
};

const FIELD_NAMES = {
  name: ['fname', 'name'],
  age: ['age'],
  gender: ['gender'],
  idType: ['photoIdType', 'idType'],
  idNumber: ['idProofNumber', 'idNumber'],
  email: ['emailId', 'pilgrimEmail', 'email'],
  city: ['city', 'pilgrimCity'],
  state: ['state', 'pilgrimState'],
  country: ['country', 'pilgrimCountry'],
  pincode: ['zipCode', 'pincode', 'pilgrimPincode'],
  gothram: ['gothram'],
};

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

function findAll(fieldKey) {
  const names = FIELD_NAMES[fieldKey] || [];
  for (const n of names) {
    const els = document.querySelectorAll(`input[name="${n}"]`);
    if (els.length > 0) return els;
  }
  return [];
}

function findOne(fieldKey) {
  return findAll(fieldKey)[0] || null;
}

async function waitForFieldAt(fieldKey, index, timeoutMs = 3000) {
  const start = Date.now();
  let el = null;
  while (Date.now() - start < timeoutMs) {
    el = findAll(fieldKey)[index] || null;
    if (el && !el.disabled) return el;
    await delay(100);
  }
  return el;
}

// Builds a KeyboardEvent that looks as close to a real keystroke as
// possible — including keyCode/which, which some older validation code
// still reads even though they're deprecated (they're read-only on the
// prototype, so we redefine them on the instance before dispatching).
function makeKeyEvent(type, char) {
  const keyCode = char === ' ' ? 32 : char.toUpperCase().charCodeAt(0);
  const code = char === ' ' ? 'Space'
    : /[a-zA-Z]/.test(char) ? 'Key' + char.toUpperCase()
    : /[0-9]/.test(char) ? 'Digit' + char
    : 'Unidentified';
  const event = new KeyboardEvent(type, { key: char, code, bubbles: true, cancelable: true });
  try {
    Object.defineProperty(event, 'keyCode', { get: () => keyCode });
    Object.defineProperty(event, 'which', { get: () => keyCode });
  } catch (e) { /* ignore if the browser won't allow redefining these */ }
  return event;
}

async function typeNativeValue(element, value) {
  if (!element) {
    console.warn(`typeNativeValue: no element passed for value "${value}" — field wasn't found.`);
    return;
  }
  value = String(value ?? '');
  if (!value) {
    console.warn('typeNativeValue: empty value, skipping', element);
    return;
  }
  element.removeAttribute('disabled');

  const originalMaxLength = element.getAttribute('maxlength');
  if (originalMaxLength !== null && Number(originalMaxLength) < value.length) {
    element.setAttribute('maxlength', String(value.length));
  }

  // Insert like real typing; setting .value from script doesn't stick on this page
  element.focus();
  element.select();
  document.execCommand('insertText', false, value);
  await delay(100);

  element.dispatchEvent(new Event('change', { bubbles: true }));
  element.blur();

  if (originalMaxLength !== null) {
    element.setAttribute('maxlength', originalMaxLength);
  }

  if (element.value !== value) {
    console.warn(`Value mismatch — expected "${value}" but field shows "${element.value}"`);
  }
}

// Fills each ID number once its ID type is picked, and again if the page clears it.
let watcher = null;
function watchIdNumbers(durationMs = 120000) {
  clearTimeout(watcher);
  const stopAt = Date.now() + durationMs;
  const tick = async () => {
    for (let i = 0; i < pilgrims.length; i++) {
      const idType = findAll('idType')[i];
      const idNum = findAll('idNumber')[i];
      if (idType?.value && idNum && !idNum.disabled && !idNum.value) {
        const rowName = findAll('name')[i]?.value.trim().toLowerCase();
        const person = pilgrims.find(p => p.name.trim().toLowerCase() === rowName);
        if (person) await typeNativeValue(idNum, person.idNum);
      }
    }
    if (Date.now() < stopAt) watcher = setTimeout(tick, 700);
    else console.log('Stopped watching ID fields.');
  };
  tick();
}

async function executeAutofill() {
  clearTimeout(watcher);
  console.log("Starting advanced autofill sequence...");

  const rowCount = findAll('name').length;
  console.log(`Name fields found: ${rowCount}, pilgrims in data: ${pilgrims.length}`);
  if (rowCount === 0) {
    console.warn("No pilgrim name fields matched any known name — run logFormFields() and add the real name to FIELD_NAMES.name");
  }

  for (let i = 0; i < pilgrims.length; i++) {
    const person = pilgrims[i];

    const nameEl = findAll('name')[i];
    if (!nameEl) console.warn(`Row ${i}: name field not found.`);
    await typeNativeValue(nameEl, person.name);
    await delay(100);

    const ageEl = findAll('age')[i];
    if (!ageEl) console.warn(`Row ${i}: age field not found.`);
    await typeNativeValue(ageEl, person.age);
    await delay(100);

    await delay(150);
  }

  await typeNativeValue(findOne('email'), contactDetails.email);
  await typeNativeValue(findOne('city'), contactDetails.city);
  await typeNativeValue(findOne('state'), contactDetails.state);
  await typeNativeValue(findOne('country'), contactDetails.country);
  await typeNativeValue(findOne('pincode'), contactDetails.pincode);

  const gothramEl = findOne('gothram');
  if (gothramEl) {
    await typeNativeValue(gothramEl, contactDetails.gothram);
  }

  watchIdNumbers();
  console.log("Autofill completed. Pick ID types within 2 minutes to fill ID numbers.");
}

function verifyFilled() {
  console.log("--- Pilgrim rows ---");
  pilgrims.forEach((person, i) => {
    ['name', 'age', 'gender', 'idType', 'idNumber'].forEach((key) => {
      const el = findAll(key)[i];
      if (!el) console.log(`❌ ${key} #${i}: field not found`);
      else if (!el.value) console.log(`❌ ${key} #${i}: EMPTY`);
      else console.log(`✅ ${key} #${i}: "${el.value}"`);
    });
  });

  console.log("--- General details ---");
  ['email', 'city', 'state', 'country', 'pincode', 'gothram'].forEach((key) => {
    const el = findOne(key);
    if (!el) console.log(`— ${key}: field not present on this form`);
    else if (!el.value) console.log(`❌ ${key}: EMPTY`);
    else console.log(`✅ ${key}: "${el.value}"`);
  });
}

function logFormFields() {
  const fields = document.querySelectorAll('input, select, textarea');
  console.log(`Found ${fields.length} field(s):`);
  fields.forEach(el => {
    console.log(
      `<${el.tagName.toLowerCase()}>`,
      'name=' + JSON.stringify(el.name || ''),
      'id=' + JSON.stringify(el.id || ''),
      'type=' + JSON.stringify(el.type || ''),
      'readonly=' + el.readOnly,
      'value=' + JSON.stringify(el.value || '')
    );
  });
}

// Expose the diagnostics to the page's console (window), since this file
// now runs in the main world — typing verifyFilled()/logFormFields() in
// DevTools will reach these directly.
window.verifyFilled = verifyFilled;
window.logFormFields = logFormFields;

const triggerBtn = document.createElement("button");
triggerBtn.innerText = "⚡ Fill All Details (v4)";
triggerBtn.style.cssText = `
  position: fixed;
  top: 20px;
  right: 20px;
  z-index: 999999;
  padding: 12px 20px;
  background-color: #ff6600;
  color: #ffffff;
  font-size: 14px;
  font-weight: bold;
  border: none;
  border-radius: 6px;
  cursor: pointer;
  box-shadow: 0 4px 10px rgba(0,0,0,0.3);
`;

triggerBtn.onclick = (e) => {
  e.preventDefault();
  executeAutofill().catch(err => console.error('Autofill stopped:', err));
};

document.body.appendChild(triggerBtn);
