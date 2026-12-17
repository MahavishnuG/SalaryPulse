import test from 'node:test';
import assert from 'node:assert/strict';
import { ageOn, firstName, isBirthday, validateProfile } from './profile';

const today = new Date(2026, 11, 17, 12);

test('valid name and DOB pass', () => {
  assert.equal(validateProfile('Maddy', '1998-05-20', today).ok, true);
  assert.equal(validateProfile('  மகாவிஷ்ணு  ', '1998-05-20', today).ok, true);
  assert.equal(validateProfile("K R Mamatha-D'Souza", '1990-01-01', today).ok, true);
});

test('bad input is rejected with a message', () => {
  assert.ok(validateProfile('', '1998-05-20', today).nameError);
  assert.ok(validateProfile('M', '1998-05-20', today).nameError);
  assert.ok(validateProfile('Maddy123', '1998-05-20', today).nameError);
  assert.ok(validateProfile('Maddy', '', today).dobError);
  assert.ok(validateProfile('Maddy', '2027-01-01', today).dobError);
  assert.ok(validateProfile('Maddy', '1998-02-30', today).dobError);
  assert.ok(validateProfile('Maddy', '2020-01-01', today).dobError); // age 6
});

test('first name and age', () => {
  assert.equal(firstName({ name: '  maddy   kumar ', dob: '1998-05-20', createdAt: '' }), 'Maddy');
  assert.equal(firstName(undefined), '');
  assert.equal(ageOn('1998-12-17', today), 28);
  assert.equal(ageOn('1998-12-18', today), 27);
});

test('birthday detection, including 29 Feb', () => {
  assert.equal(isBirthday('1998-12-17', today), true);
  assert.equal(isBirthday('1998-12-18', today), false);
  assert.equal(isBirthday('2000-02-29', new Date(2027, 1, 28)), true);
  assert.equal(isBirthday('2000-02-29', new Date(2028, 1, 28)), false);
  assert.equal(isBirthday('2000-02-29', new Date(2028, 1, 29)), true);
});

import { cleanMobile, displayName, validateEmail, validateMobile } from './profile';

test('mobile is optional and must be a valid Indian number', () => {
  assert.equal(validateMobile(''), undefined);
  assert.equal(validateMobile('98765 43210'), undefined);
  assert.equal(validateMobile('+91 98765-43210'), undefined);
  assert.equal(validateMobile('09876543210'), undefined);
  assert.ok(validateMobile('12345'));
  assert.ok(validateMobile('5876543210'));
  assert.equal(cleanMobile('+91 98765 43210'), '9876543210');
});

test('email is optional and checked', () => {
  assert.equal(validateEmail(''), undefined);
  assert.equal(validateEmail('maddy@gmail.com'), undefined);
  assert.ok(validateEmail('maddy@'));
  assert.ok(validateEmail('maddy gmail.com'));
});

test('displayName keeps the full name', () => {
  assert.equal(displayName({ name: '  Mahavishnu   G ' }), 'Mahavishnu G');
  assert.equal(displayName(undefined), '');
});
