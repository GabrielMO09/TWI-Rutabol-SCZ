IF DB_ID(N'$(db)') IS NULL CREATE DATABASE [$(db)];
GO
IF SUSER_ID(N'$(usr)') IS NULL CREATE LOGIN [$(usr)] WITH PASSWORD = N'$(pass)';
ELSE ALTER LOGIN [$(usr)] WITH PASSWORD = N'$(pass)';
GO
USE [$(db)];
GO
IF USER_ID(N'$(usr)') IS NULL CREATE USER [$(usr)] FOR LOGIN [$(usr)];
GO
