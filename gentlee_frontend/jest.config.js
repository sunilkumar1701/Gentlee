module.exports = {
  preset: '@react-native/jest-preset',
  roots: ['<rootDir>/__tests__', '<rootDir>/src'],
  testMatch: ['**/?(*.)+(test).[jt]s?(x)'],
  transform: {'^.+\\.jsx$': 'babel-jest'},
  setupFilesAfterEnv: ['<rootDir>/__tests__/setup.js'],
};
