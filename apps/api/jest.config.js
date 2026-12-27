/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testMatch: ['<rootDir>/src/**/*.test.ts'],
  moduleFileExtensions: ['ts', 'js', 'json'],
  moduleNameMapper: {
    '^@eventflow/shared$': '<rootDir>/../../packages/shared/src/index.ts',
  },
  testTimeout: 120000,
  forceExit: true,
};
