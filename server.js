const express = require('express');
const bodyParser = require('body-parser');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3000;


app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static('public'));
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

const dataDir = path.join(__dirname, 'data');
const registrationsFile = path.join(dataDir, 'registrations.json');

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir);
}

if (!fs.existsSync(registrationsFile)) {
  fs.writeFileSync(registrationsFile, JSON.stringify([]));
}


function readRegistrations() {
  const data = fs.readFileSync(registrationsFile, 'utf8');
  return JSON.parse(data);
}

function writeRegistrations(registrations) {
  fs.writeFileSync(registrationsFile, JSON.stringify(registrations, null, 2));
}

function validateCompanyName(name) {
  const registrations = readRegistrations();
  const exists = registrations.some(reg => 
    reg.companyName.toLowerCase() === name.toLowerCase()
  );
  
  if (exists) {
    return { valid: false, message: 'Company name already exists' };
  }
  
  if (name.length < 3 || name.length > 100) {
    return { valid: false, message: 'Company name must be 3-100 characters' };
  }
  
  const invalidChars = /[^a-zA-Z0-9\s&.-]/;
  if (invalidChars.test(name)) {
    return { valid: false, message: 'Company name contains invalid characters' };
  }
  
  return { valid: true };
}

function validateDirectorId(id) {
  const idPattern = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
  if (!idPattern.test(id)) {
    return { valid: false, message: 'Invalid PAN format (e.g., ABCDE1234F)' };
  }
  return { valid: true };
}

function validateEmail(email) {
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailPattern.test(email)) {
    return { valid: false, message: 'Invalid email format' };
  }
  return { valid: true };
}

function validatePhone(phone) {
  const phonePattern = /^[6-9]\d{9}$/;
  if (!phonePattern.test(phone)) {
    return { valid: false, message: 'Invalid phone (10 digits, start with 6-9)' };
  }
  return { valid: true };
}

function validateCapital(authorized, paidUp) {
  const auth = parseFloat(authorized);
  const paid = parseFloat(paidUp);
  
  if (isNaN(auth) || isNaN(paid)) {
    return { valid: false, message: 'Capital must be numeric values' };
  }
  
  if (auth < 100000) {
    return { valid: false, message: 'Authorized capital minimum is ₹1,00,000' };
  }
  
  if (paid > auth) {
    return { valid: false, message: 'Paid-up capital cannot exceed authorized capital' };
  }
  
  if (paid < auth * 0.25) {
    return { valid: false, message: 'Paid-up capital must be at least 25% of authorized' };
  }
  
  return { valid: true };
}

function validateShareholding(shares) {
  const total = shares.reduce((sum, share) => sum + parseFloat(share.percentage), 0);
  
  if (Math.abs(total - 100) > 0.01) {
    return { valid: false, message: `Total shareholding is ${total}%, must equal 100%` };
  }
  
  return { valid: true };
}

app.get('/', (req, res) => {
  res.render('registration', { 
    title: 'Company Registration',
    errors: null,
    formData: null
  });
});

app.post('/register-company', (req, res) => {
  const errors = [];
  

  const nameValidation = validateCompanyName(req.body.companyName);
  if (!nameValidation.valid) {
    errors.push(nameValidation.message);
  }
  

  const validTypes = ['Private Limited', 'LLP', 'Partnership', 'Sole Proprietorship'];
  if (!validTypes.includes(req.body.companyType)) {
    errors.push('Invalid company type selected');
  }
  
 
  const emailValidation = validateEmail(req.body.email);
  if (!emailValidation.valid) {
    errors.push(emailValidation.message);
  }
  
  const phoneValidation = validatePhone(req.body.phone);
  if (!phoneValidation.valid) {
    errors.push(phoneValidation.message);
  }

  if (!req.body.address || req.body.address.trim().length < 10) {
    errors.push('Registered address must be at least 10 characters');
  }
  

  const directors = [];
  for (let i = 1; i <= 3; i++) {
    const name = req.body[`director${i}Name`];
    const pan = req.body[`director${i}Pan`];
    const share = req.body[`director${i}Share`];
    
    if (name && pan && share) {
      const panValidation = validateDirectorId(pan);
      if (!panValidation.valid) {
        errors.push(`Director ${i}: ${panValidation.message}`);
      }
      
      const shareNum = parseFloat(share);
      if (isNaN(shareNum) || shareNum < 0 || shareNum > 100) {
        errors.push(`Director ${i}: Invalid share percentage`);
      }
      
      directors.push({ name, pan, percentage: shareNum });
    }
  }
  
  if (directors.length === 0) {
    errors.push('At least one director is required');
  } else {
    const shareValidation = validateShareholding(directors);
    if (!shareValidation.valid) {
      errors.push(shareValidation.message);
    }
  }
  

  const capitalValidation = validateCapital(
    req.body.authorizedCapital,
    req.body.paidUpCapital
  );
  if (!capitalValidation.valid) {
    errors.push(capitalValidation.message);
  }

  if (!req.body.declaration) {
    errors.push('Declaration acceptance is required');
  }
  

  if (errors.length > 0) {
    return res.render('registration', {
      title: 'Company Registration',
      errors: errors,
      formData: req.body
    });
  }
  
 
  const registrationData = {
    id: Date.now(),
    companyName: req.body.companyName,
    companyType: req.body.companyType,
    email: req.body.email,
    phone: req.body.phone,
    address: req.body.address,
    city: req.body.city,
    state: req.body.state,
    pincode: req.body.pincode,
    authorizedCapital: parseFloat(req.body.authorizedCapital),
    paidUpCapital: parseFloat(req.body.paidUpCapital),
    directors: directors,
    registeredOn: new Date().toISOString(),
    status: 'Pending Verification'
  };
  
  const registrations = readRegistrations();
  registrations.push(registrationData);
  writeRegistrations(registrations);
  
  res.render('success', {
    title: 'Registration Successful',
    registration: registrationData
  });
});

app.get('/applications', (req, res) => {
  const registrations = readRegistrations();
  res.render('applications', {
    title: 'All Applications',
    registrations: registrations
  });
});


app.get('/check-name/:name', (req, res) => {
  const validation = validateCompanyName(req.params.name);
  res.json(validation);
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});